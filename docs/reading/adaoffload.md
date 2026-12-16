<script setup>
import MoeLayerTpEpDiagram from './components/MoeLayerTpEpDiagram.vue'
import Cn19NumaTopologyDiagram from './components/Cn19NumaTopologyDiagram.vue'
</script>

# AdaOffload：面向多卡 MoE 推理的自适应专家卸载

- **论文原文**：*Multi-GPU MoE Inference with Adaptive Expert Offloading*（[arXiv:2611.10219](https://arxiv.org/abs/2611.10219), 2026.11）
- **作者单位**：UC Berkeley（Ion Stoica 组）、Microsoft、上海交通大学、UT Austin、UC Davis
- **阅读日期**：2026-12-16
- **标签**：`MoE推理` `多卡卸载` `异构协同` `论文笔记`
- **一句话总结**：在单机多卡显存受限的 MoE 推理场景下，通过**异构张量并行（HTP）**解耦 GPU 与 CPU/NUMA 并行域，并结合离线争用建模与在线观测动态平衡 CPU 计算、PCIe 权重搬运与 GPU 计算开销，实现中低并发交互式服务的自适应加速。

---

## 1. 背景与核心问题

随着 **DeepSeek-V4-Flash**、**DeepSeek-V4.1-Flash**、**GLM-5.3-Flash** 等旗舰级开源 MoE 大模型能力逼近闭源模型，越来越多中小组织希望在本地单机多卡服务器上进行自托管推理（Self-hosted Inference）。然而，**GPU 显存不足**仍是最大门槛：

- **模型权重远超常规多卡显存**：即便采用 FP4 量化，DeepSeek-V4-Flash 权重仍需约 **145 GiB**，GLM-5.3-Flash 需 **176 GiB**，DeepSeek-V4.1-Flash 更是高达 **475 GiB**；
- **长上下文与并发下的 KV Cache 压力**：即便多卡勉强装下全量权重，留给 KV Cache 的显存也极其有限（例如 8×L4 全量驻留 DeepSeek-V4-Flash 时仅剩 5.5 GiB 给 KV Cache，而留一半显存做专家缓存后可腾出 49 GiB 给 KV Cache）；
- **借助 CPU 协同计算（Hybrid Expert Execution）**：利用 MoE 每次仅激活少数专家的稀疏性，将大部分冷专家留在主机 DRAM，GPU 只缓存部分热专家；缓存缺失时让 CPU 直接计算部分专家、只回传较小激活张量，以缓解 PCIe 带宽瓶颈。

**现有系统的痛点**：早期单卡系统（如 Fiddler、FreeToken）无法处理多卡并行与跨卡资源争用；现有支持多卡的混合系统（如 KTransformers、llama.cpp、Ollama）在 Decode 阶段采用静态 CPU–GPU 划分，加卡后 CPU 反而成为死瓶颈，且无法适应不同 Batch Size 和 Prefill 长度的动态变化。

::: info 本文核心解决思路
**并行组织上**，采用 **TP（异构张量并行 HTP）** 组织多卡与 CPU 并行；**执行调度上**，通过离线建模捕获主机内存带宽争用，并在运行时动态决定搬运多大比例 $q$ 的未命中专家到 GPU、其余留在 CPU 计算，通过**平衡 GPU 计算、CPU 计算与 PCIe 传输开销**实现整体加速。
:::

---

## 2. 核心结论：为什么本文认为多卡混合推理中 TP 优于 EP？

论文 §3.2（Observation 1）系统对比了 **PP**、**EP** 与 **TP**，给出了整篇论文最核心的架构判断：**TP 比 PP 和 EP 更契合多卡混合专家执行。**

1. **相比 PP（流水线并行）**：PP 需要足够多的 micro-batch 才能隐藏流水线气泡，不适合中低并发交互式服务，且模型层间异构性会加剧阶段失衡。
2. **相比 EP（专家并行）**：
   - EP 将完整专家分配到不同 GPU 并靠两次 `All-to-All` 收发 Token，低/中并发下极易因路由偏斜出现严重负载不均；
   - 在混合卸载场景下，**路由偏斜会直接转化为不均衡的 PCIe 权重传输与 CPU 访存**（部分 PCIe 链路和 NUMA 节点过载，另一部分闲置），而动态重平衡专家又要引入额外权重搬运；
   - 相比之下，**TP 将每个专家切分到组内全部 GPU**，天然将计算负载和权重 H2D 传输均匀分摊到所有 PCIe 链路与 NUMA 节点；同时 TP 的 `AllReduce` 通信模式比 EP 的 `All-to-All` 更规则，在 PCIe 上更易优化。
3. **延伸结论（Observation 2）**：CPU 与 GPU 的 TP 域必须解耦——CPU 侧不能照搬 GPU 的 TP 度，也不能完全不切分，而应结合 NUMA 拓扑和单 NUMA 内的内核效率独立选择切分度（即 **HTP**）。

---

## 3. 核心系统设计

AdaOffload 的整体架构如图 1 所示，包含三大核心模块：**异构张量并行（HTP, §3.2）**、**离线争用建模（§3.3）** 与 **在线观测与异步策略调度（§3.4）**。

![AdaOffload 系统整体架构](/images/adaoffload/fig4-overview.png)

*图 1（原论文 Figure 4）：AdaOffload 整体架构。左侧展示 GPU-TP 与 CPU-TP 解耦的 HTP 与离线代价查找表；右侧展示在线轻量插桩、异步策略求解（如 $q=1/3$ 仅将 E3 经 PCIe 拉至 GPU）及 CPU / PCIe / GPU 三路重叠时间线。*

### 3.1 异构张量并行（HTP）与 CPU 尾延迟治理

- **解耦的双 TP 域**：GPU 侧按卡数做 `GPU-TP`；CPU 侧先按主机 **NUMA 节点数** 切分，再通过 Profiling 选择单 NUMA 内最优切分因子，得到独立并行度 $TP_c = N_{\text{NUMA}} \times \text{intra-NUMA degree}$（如图 1 中 `CPU-TP4` 配合 `GPU-TP8`）。
- **两步归约**：Step 1 由各 NUMA 对应的一张 GPU 汇总本地 CPU 的部分输出；Step 2 全卡做一次统一 `AllReduce` 得到最终层输出。
- **Spin Polling 压尾延迟**：HTP 归约受制于最慢的 CPU 分片，OS 调度抢占易产生长尾延迟；启用自旋轮询（Spin Polling）后 CPU 任务尾延迟大幅收敛（见图 2）。

![CPU 切分效率与自旋等待尾延迟对比](/images/adaoffload/fig5-cpu-efficiency.png)

*图 2（原论文 Figure 5）：(a) 不同 NUMA 内切分宽度下的 CPU 核效率；(b) 开启 Spin Polling 前后 CPU 任务的尾延迟分布。*

### 3.2 离线性能建模与争用 Profiling

单个 MoE 层的执行时间由分配到设备 $d \in \{c, g\}$ 的**总 Token 负载** $L_d = \sum_{e \in E_d} n_e$ 和**唯一专家数** $U_d = |E_d|$ 决定：

$$
T_{\text{exec}, d} \approx \max\!\left(\frac{6 H H_E L_d}{\text{Comp}_d},\; \frac{3 H H_E U_d s_e}{\text{MemBW}_d}\right)
$$

$$
T_{\text{MoE,hybrid}} \approx \max\!\left(T_{\text{exec}, c},\; T_{\text{exec}, g} + \frac{3 H H_E U_f s_e}{\text{HtoDBW}}\right)
$$

因为 CPU 计算与多卡并发 H2D 共享主机内存带宽，AdaOffload 在配置好的 HTP 环境下实测全卡并发争用时的三张查找表 $\hat{T}_{\text{CPU}}(L, U)$、$\hat{T}_{\text{GPU}}(L, U)$ 和 $\hat{T}_{\text{fetch}}(F \mid L_c, U_c)$，并对大 Batch（$b > 8$）用四点线性回归外推（平均 WAPE 仅 1.99%）。

### 3.3 在线观测与阶段自适应调度

系统通过轻量级插桩采样每层命中/缺失专家与负载分布（平均开销 4.04%），在后台异步求解最优策略（平均耗时 4.1 ms，兼容 CUDA Graph）：

- **Decode 阶段**：从 $Q = \{0, 1/64, \dots, 1\}$ 中选取搬运比例 $q^*$，使总层估计耗时最小，实现 CPU 计算、PCIe 搬运与 GPU 计算三路时间对齐：

$$
a^* = \arg\min_{a \in \mathcal{A}} \sum_{\ell=1}^{N_{\text{layers}}} \hat{T}_\ell(\mathcal{S} \mid a), \qquad \mathcal{A} = \{\text{hybrid}(q) : q \in Q\}
$$

- **Prefill 阶段**：在短 Prefill 的 `hybrid(q)` 与长 Prefill 的**下一层全量专家流式预取** `prefetch` 之间自适应切换（流式预取耗时 $T_{\text{MoE,prefetch}} = \max(T_{\text{exec}, g},\; \frac{\sum_{e \in E} S_e}{\text{HtoDBW}})$）。

---

## 4. 主实验设置与 Baseline 对比

### 4.1 实验环境、主模型与 Baseline

- **主力测试平台（4 套异构多卡节点）**：

| 平台 | GPU 配置 | CPU（核数） | Host DRAM | 单路 PCIe 带宽 | 实测聚合 H2D 带宽 |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **Mibura** | L4 × 4 | Xeon 4410Y (24) | 256 GiB | Gen4 (32 GB/s) | 98.0 GB/s |
| **GCP** | L4 × 8 | Xeon (48) | 402 GiB | Gen3 (16 GB/s) | 33.3 GB/s |
| **NVIDIA** | PRO 6000 × 2（异 Switch） | TR PRO 7955WX (16) | 480 GiB | Gen5 (64 GB/s) | 103.2 GB/s |
| **AWS** | PRO 6000 × 2（同 Switch） | Xeon 8559C (24) | 500 GiB | Gen5 (64 GB/s) | 50.8 GB/s |

- **主实验模型与负载**：主力模型为 **DeepSeek-V4-Flash**（284B / 13B 激活，Top-6，MXFP4 量化总权重 145.3 GiB），所有系统统一保留**一半可用 GPU 显存**作专家缓存。测试两类典型任务，并发度 $C \in \{1, 4, 8\}$：
  1. **数学推理（AIME24 + AIME25）**：单轮 Decode 密集型，中位输入 206 tokens，中位输出 4032 tokens；
  2. **Agent 编程（SWE-bench Verified + Claude Code）**：多轮长上下文，初始任务中位 9339 tokens，多轮工具调用。
- **对比的三个多卡 Baseline**：

| 系统 | 硬件 / Batch 感知 | 默认多卡并行 | 特点与主要瓶颈 |
| :--- | :---: | :---: | :--- |
| **KTransformers**（+ SGLang） | ✗ / ✗ | **TP** | CPU 算子强，但 Decode 专家划分静态固定，高并发/加卡时 CPU 锁死成瓶颈，长 Prefill 效率弱于流式预取。 |
| **llama.cpp** | ✗ / ✗ | **PP** | 默认流水线并行 + 静态卸载，低并发气泡大；Agent 编程中频繁出现 Prefix Cache 失效导致重复长 Prefill。 |
| **Ollama** | ✗ / ✗ | **PP** | 同样基于 PP 与静态划分，单轮推理接近 llama.cpp，但在高并发 Agent 编程中普遍触发 30 分钟会话超时。 |
| **AdaOffload (Ours)** | ✓ / ✓ | **HTP** | 解耦 GPU/CPU TP 域 + 争用感知动态调节 $q$ + Prefill 全层预取自适应切换。 |

### 4.2 主实验结果对比

#### 1. 数学推理（AIME, DeepSeek-V4-Flash）

![AIME 数学推理端到端对比](/images/adaoffload/fig7-aime-e2e.png)

*图 3（原论文 Figure 7）：四套平台在并发 C=1, 4, 8 下 AIME 任务的 Decode 吞吐与平均 TTFT 对比。*

- **整体提升**：相对最强 Baseline，在并发 `C = 1 / 4 / 8` 下平均 Decode 吞吐提升 **1.30× / 1.88× / 2.47×**，TTFT 降低 **41% / 57% / 67%**；
- **Baseline 对比**：C=1 时 KTransformers 在弱卡平台略优于 llama.cpp/Ollama，但在高带宽平台反被超越；当并发升至 C=4/8 时，KTransformers 因静态划分导致 CPU 彻底打满（吞吐停滞甚至倒退），而 AdaOffload 动态拉高 GPU 协同比例，在 NVIDIA 平台上达到 **`139.9 tok/s`**（最强 Baseline 仅 `49.0 tok/s`），TTFT 稳定在 **`1.0–1.6s`**。

#### 2. Agent 编程（SWE-bench Verified）

![Agent 编程任务端到端对比](/images/adaoffload/fig8-coding-e2e.png)

*图 4（原论文 Figure 8）：四套平台在并发 C=1, 4, 8 下 SWE-bench 任务的 Decode 吞吐与可见 TTFT 对比（`×` 表示触发 30 分钟超时）。*

- **整体提升**：中低并发下 Decode 吞吐平均提升 **4.82×**；
- **Baseline 对比**：Ollama 除 C=1 外几乎全部超时；高并发下 llama.cpp 与 KTransformers 受限于前缀缓存失效和低效长 Prefill，可见 TTFT 飙升至 **30s～335s**、Decode 吞吐跌至个位数（`0.75–9.4 tok/s`）；AdaOffload 通过长 Prefill 自动切换全层流式预取，将 TTFT 稳控在 **`1.6–6.4s`**，吞吐保持在 **`40.1–70.2 tok/s`**。

---

## 5. 深入拆解与实测反思：EP vs. TP 通信机制与双路 NUMA 拓扑

为了更直观地审视 AdaOffload “低 BS 下 TP 优于 EP” 这一核心前提，本节先从**单个 MoE Transformer 层的完整前向与通信机制**对比 TP 与 EP（结合 OSDI'26 论文 Figure 6），再落到我们自己服务器（`cn19`：双路 Xeon 5318Y + 4×5090 PCIe 4.0）的真实硬件拓扑与实测数据上。

### 5.1 EP 与 TP 的区别及层内完整通信流程

先看 OSDI'26 论文（*Achieving Cloud-Grade SLOs for Local MoE Inference through CPU–GPU Hybrid Design*）的 **Figure 6**，它清晰展示了 `EP=2` 下**标准 EP** 与针对单机小卡数优化的 **SmallEP** 在 MoE 内部的通信差异：

![OSDI'26 Figure 6：Standard EP 与 SmallEP 工作流对比](/images/adaoffload/osdi26-fig6-ep.png)

*图 5（引自 OSDI'26 Figure 6）：EP=2 下的两种专家并行通信流。(a) 标准 EP 经 Gate/Sorting 后做 `All-to-All Dispatch` 与 `All-to-All Combine`；(b) SmallEP 先 `All-Gather` 全量 Token，各卡本地做 Gate/Sorting 并压成 `[N, D]` 部分和后再做 `All-to-All & Reduce`，在 $S \le A$ 时大幅削减通信量。*

在 OSDI'26 Figure 6 的基础上，补全一个完整 Transformer MoE 层里的其他组件——包括 **RMSNorm、Attention（QKV / KV Cache / O_proj）、Residual Add、Shared Expert 以及 Gate/Router**——可以通过下方交互图对比 **TP=2**、**Standard EP=2** 与 **SmallEP=2** 在同一层内究竟是如何分工与通信的：

<MoeLayerTpEpDiagram />

将三者的核心差异与通信开销汇总如下：

| 维度 | **TP（张量并行）** | **Standard EP（标准专家并行，Fig. 6a）** | **SmallEP（小卡 EP 优化，Fig. 6b）** |
| :--- | :--- | :--- | :--- |
| **权重切分方式** | Attention 与**每一个**专家（含 Shared & Routed）都切分到所有卡 | 每个 Routed 专家**完整**驻留在一张卡上；Shared Expert 与 Gate 整份复制 | 同 Standard EP（专家完整不切分） |
| **Attention 配合方式** | 按 Head 切分（KV Cache 均分），O_proj 后必做 **`AllReduce` ①** | 常配 **DP-Attention**（零通信）或 **CP StripedAttention**（`Ring Pass-KV`）；也可配 TP-Attn | 同 Standard EP（OSDI'26 Prefill 中配 CP StripedAttention） |
| **Gate 与 Shared Expert** | Gate 全副本计算；Shared Expert 按 TP 切分并与 Routed 合并做一次归约 | 每卡对本地 `N/2` tokens 算 Gate 与完整 Shared Expert（**Shared 零通信**） | 先 All-Gather，再每卡对全量 `N` tokens 冗余算 Gate/Sorting（开销 <5%） |
| **MoE 阶段通信原语** | **`AllReduce` ②**（汇总所有卡的局部加权和） | **`All-to-All Dispatch`** + **`All-to-All Combine`** | **`All-Gather`** + **`All-to-All & Reduce` (Reduce-Scatter)** |
| **MoE 通信量（每链路）** | 与激活专家数 $A$ 无关，单次约 $\propto N \cdot D$ | 双向各约 $\dfrac{N \cdot A \cdot D}{S}$（$S$ 为 EP 大小；小 $S$、大 $A$ 时会被放大 $A/S$ 倍） | 双向各封顶为 $N \cdot D$；当 $S \le A$ 时显著优于标准 EP（实测省 ~50%） |
| **显存与负载均衡特征** | 天然负载均衡，但小矩阵切分会引入额外 Workspace/Scale 显存开销，且强制多卡锁步 | 专家完整、**显存利用率更高**、打破锁步；但低 BS 下路由偏斜易致部分卡过载、部分卡空闲 | 保留 EP 完整专家优势，同时消除小 EP 下的 Dispatch/Combine 通信放大 |

---

### 5.2 落到真实双路 NUMA + 四路 PCIe 拓扑（`cn19`）的流向对比

进一步把上述 **TP**、**分层 EP** 与 **全 EP** 放回我们服务器 `cn19`（双路 Xeon 5318Y，NUMA 0 挂 `GPU0/1`、NUMA 1 挂 `GPU2/3`，同 NUMA 互联为 `NODE`，跨 NUMA 为慢速 `SYS (UPI)`）的真实物理拓扑上，就能直观看出 **AdaOffload 的 HTP 到底解决了什么，又回避了什么**：

<Cn19NumaTopologyDiagram />

**一句话对照看懂这三种模式在我们 `cn19` 实测表里的表现差异：**

- **1. `TP=4` / AdaOffload (HTP)**：虽然权重分片可以按 NUMA 本地拉取，但 **每层全卡 `AllReduce` 必撞慢速 `SYS (UPI)`**，4 张卡必须同步锁步，且切分额外多占 `1.2 GiB/卡` 显存（只能常驻 `G=96`）→ 实测 `BS=8` 仅 **`63.6 tok/s`**、`6k Prefill` 仅 **`187 tok/s`**。
- **2. `EP=2` 分层（`moe_tp=2 × ep=2`）**：把 `TP=2` 的 `AllReduce` 严严实实锁死在各自 NUMA 的 **`NODE`** 内部，跨 **`SYS (UPI)`** 只走稀疏的 `ep=2` Token 路由，既避开跨 UPI 全归约又缓解了单卡倾斜 → 同为 `G=96` 下，`BS=8` 直接冲到 **`67.6 tok/s`**（同 `G` 最高）。
- **3. `EP=4` + 非锁步空闲卡窃取**：每卡存完整专家、**零 `AllReduce`**、省下 `1.2 GiB/卡` 换到 **`G=128`**（`BS=8` 涨到 **`76.4 tok/s`**、`6k Prefill` 涨到 **`285 tok/s`**）；更关键的是**彻底打破 4 卡锁步**——后续可以做 AdaOffload/HTP 物理上做不到的**“NUMA 1 空闲卡独立流式窃取 CPU 冷专家，与 NUMA 0 的 CPU 计算完全错开 DDR4 争用”**。

### 5.3 后续 Idea 补充（待完善）

::: tip 待补充占位
后续在此补充围绕 **EP 显存红利放大 $G$（混合精度/动态缓存）+ 非锁步空闲卡跨 NUMA 窃取冷专家 + Prefill 流式加载** 的具体系统设计与原型验证方案。
:::
