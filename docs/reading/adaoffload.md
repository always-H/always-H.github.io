# AdaOffload：面向多卡 MoE 推理的自适应专家卸载

- **论文原文**：*Multi-GPU MoE Inference with Adaptive Expert Offloading*（[arXiv:2611.10219](https://arxiv.org/abs/2611.10219), 2026.11）
- **作者单位**：UC Berkeley（Ion Stoica 组）、Microsoft、上海交通大学、UT Austin、UC Davis
- **阅读日期**：2026-12-16
- **标签**：`MoE推理` `多卡卸载` `异构协同` `论文笔记`
- **一句话总结**：在单机多卡显存受限的 MoE 推理场景下，通过**异构张量并行（HTP）**解耦 GPU 与 CPU/NUMA 并行域，并结合离线争用建模与在线观测动态平衡 CPU 计算、PCIe 权重搬运与 GPU 计算开销，实现中低并发交互式服务的自适应加速。

---

## 1. 背景与核心问题

随着 **DeepSeek-V4-Flash**、**DeepSeek-V4.1-Flash**、**GLM-5.3-Flash**、**GLM-5.2** 等旗舰级开源 MoE 大模型能力不断逼近闭源模型，越来越多中小组织和本地团队希望在自有服务器或租用云节点上进行自托管推理（Self-hosted Inference），兼顾数据隐私与成本可控。

但在**单机多卡**环境下部署这些旗舰模型，依然面临尖锐的显存墙问题：

- **权重体量远超常规多卡显存**：即便采用 FP4 量化，DeepSeek-V4-Flash 权重仍需约 **145 GiB**，GLM-5.3-Flash 需 **176 GiB**，DeepSeek-V4.1-Flash 更是达到 **475 GiB**。
- **长上下文与并发加剧 KV Cache 挤压**：即使某些多卡配置勉强装下全量权重，剩余显存也几乎无法支撑长上下文和并发请求的 KV Cache（论文指出，在 8×L4 上全量驻留 DeepSeek-V4-Flash 仅剩 5.5 GiB 给 KV Cache，只够 124K tokens；而将一半显存用于专家缓存后可腾出 49 GiB 给 KV Cache，支持 1.1M tokens）。
- **必须借助 CPU 协同计算（Hybrid Expert Execution）**：利用 MoE 每次仅激活少数专家的稀疏性，将大部分冷专家留在主机内存（CPU DRAM），GPU 仅缓存一部分热专家。遇到缓存缺失（Cache Miss）时，与其把所有大权重都经受限的 PCIe 拉回 GPU，不如让 CPU 直接算一部分未命中专家，仅回传较小的激活张量。

**现有系统的核心短板**：
1. 早期工作（如 Fiddler、FreeToken 等）主要聚焦**单卡 + 单请求**，没有处理多卡下的并行切分与跨卡/跨 NUMA 资源争用；
2. 现有支持多卡的混合推理系统（如 KTransformers、Ollama、llama.cpp）在 Decode 阶段采用**静态 CPU–GPU 专家划分**，加卡后 CPU 反而成为死瓶颈，多出来的 GPU 算力和聚合 PCIe 带宽无法被利用；
3. 面对推理与 Agent 编程等混合负载时，不同 Batch Size 与 Prefill 长度下的最优执行策略变化极大，固定策略难以兼顾。

::: info 本文核心解决思路
**并行组织上**，采用 **TP（具体为异构张量并行 HTP）** 组织多卡与 CPU 并行；**执行调度上**，通过离线 Profiling 刻画共享带宽争用，并在运行时动态决定将多大比例的未命中专家经 PCIe 搬运到 GPU 计算、其余留在 CPU 计算，使 **CPU 计算、PCIe 传输与 GPU 计算三者的开销尽量平衡**，从而最大化整体推理速度。
:::

---

## 2. 核心结论：为什么本文认为多卡混合推理中 TP 优于 EP？

在单机多卡 + CPU 混合执行场景下，论文 §3.2（Observation 1）系统对比了 **PP（流水线并行）**、**EP（专家并行）** 与 **TP（张量并行）**，得出了整篇论文最基础的架构结论：**TP 比 PP 和 EP 更契合多卡混合专家执行。**

1. **为什么不选 PP（Pipeline Parallelism）？**
   - PP 按层切分模型，需要足够多的 micro-batch 才能填满流水线气泡，不适合本文目标的**中低并发交互式服务**；
   - 现代 MoE 模型各层计算与路由特征越来越不均匀，进一步放大了流水线阶段间的负载失衡。

2. **为什么认为 TP 优于 EP（Expert Parallelism）？**
   - **EP 的痛点**：EP 将完整专家分配给不同 Worker，并依赖两次 `All-to-All` 完成 Token 分发与回收。在低/中并发（Token 较少）时，EP 极易因路由偏斜产生严重负载不均；**更重要的是，在混合卸载场景下，路由偏斜会直接演变为不均衡的 PCIe 权重搬运与 CPU 访存**——部分 PCIe 链路和 NUMA 节点被打满过载，另一些则白白闲置。若想动态重平衡专家分布，又会触发额外的权重搬运，雪上加霜。
   - **TP 的优势**：TP 将每个专家的权重矩阵均匀切分到组内所有 GPU 上，天然使**计算负载与权重 H2D 传输均匀分摊到每一条 PCIe 链路和每个 NUMA 节点**，避免局部链路热点和掉队节点（Straggler）；同时，TP 引入的 `AllReduce` 通信模式比 EP 的 `All-to-All` 更加规则，在 PCIe 互联下更容易优化。

3. **延伸结论（Observation 2）：CPU 与 GPU 的 TP 域必须解耦**
   - 如果完全不对 CPU 专家切分，会遭遇严重的跨 NUMA 访存退化；
   - 但如果直接把 GPU 的 TP 度照搬给 CPU，或者只按 NUMA 节点数粗切，同样不是最优的（CPU 核内算子效率对单个分片的中间维度宽度非常敏感）。因此需要为 CPU 和 GPU 分别独立选择最优 TP 度，即 **异构张量并行（HTP）**。

---

## 3. 核心系统设计

AdaOffload 的整体架构如图 4 所示，由三大核心模块构成：**异构张量并行（HTP, §3.2）**、**离线争用建模（Offline Profiling, §3.3）** 以及 **在线观测与异步策略调度（Online Instrumentation & Async Policy Dispatch, §3.4）**。

![AdaOffload 系统整体架构](/images/adaoffload/fig4-overview.png)

*图 1（原论文 Figure 4）：AdaOffload 架构总览。左侧为 GPU-TP 与 CPU-TP 解耦的异构张量并行与离线代价表；右侧为在线轻量插桩、异步策略求解（如选定 $q=1/3$ 仅搬运 E3 到 GPU）以及 CPU / PCIe / GPU 三路重叠执行时间线。*

### 3.1 异构张量并行（HTP）与 CPU 尾延迟治理

- **解耦的双 TP 域**：
  - **GPU 侧（`GPU-TP`）**：按节点内 GPU 数量做标准张量并行，均匀分担计算与 PCIe 权重拉取；
  - **CPU 侧（`CPU-TP`）**：先按主机 **NUMA 节点数** 切分专家张量，再在单个 NUMA 节点内根据模型形状实测 CPU 内核效率，选出最优的 NUMA 内切分因子。最终 CPU 并行度为 $TP_c = N_{\text{NUMA}} \times \text{intra-NUMA degree}$（如图 1 中 2 个 NUMA × 2 份 = `CPU-TP4`，配合 `GPU-TP8`）。
- **两步归约（Two-step Reduction）**：
  - **Step 1**：每个 NUMA 节点关联的一张 GPU 负责收集并累加该 NUMA 上所有 CPU Worker 的部分计算结果；
  - **Step 2**：所有 GPU 执行一次统一的 `AllReduce`，得到该 MoE 层的最终输出。
- **消除 CPU Worker 掉队（Spin Polling）**：由于 HTP 归约需要等待每一个 CPU 分片完成，OS 线程抢占会带来明显的长尾延迟。系统对 CPU Worker 任务队列和完成等待启用 **自旋轮询（Spin Polling）**，以少量额外 CPU 占用换取长尾延迟的大幅收敛（见图 2）。

![CPU 切分效率与自旋等待尾延迟对比](/images/adaoffload/fig5-cpu-efficiency.png)

*图 2（原论文 Figure 5）：(a) 不同 NUMA 内切分宽度下两套硬件平台的 CPU 核效率差异；(b) 开启 Spin Polling 前后 CPU 任务端到端耗时的长尾分布对比。*

### 3.2 考虑共享资源争用的离线性能建模

论文指出（Observation 3），单个 MoE 层的执行时间主要由两个负载特征决定：分配到设备 $d \in \{c, g\}$ 的**专家计算总负载** $L_d = \sum_{e \in E_d} n_e$（Token 路由总次数）以及**唯一激活专家数** $U_d = |E_d|$。设备计算耗时与混合执行总耗时近似为：

$$
T_{\text{exec}, d} \approx \max\!\left(\frac{6 H H_E L_d}{\text{Comp}_d},\; \frac{3 H H_E U_d s_e}{\text{MemBW}_d}\right)
$$

$$
T_{\text{MoE,hybrid}} \approx \max\!\left(T_{\text{exec}, c},\; T_{\text{exec}, g} + \frac{3 H H_E U_f s_e}{\text{HtoDBW}}\right)
$$

其中 $H$ 和 $H_E$ 分别为激活维度和专家隐藏维度，$s_e$ 为单参数字节数，$U_f$ 为从主机拉取到 GPU 的未命中专家数。

**关键细节**：由于 CPU 算冷专家与多卡并发 H2D 搬运权重**共享主机内存带宽**，孤立测出的带宽会严重失真。因此 AdaOffload 在配置好的 HTP 环境下，让 CPU 与全卡并发执行并实测构建三张离线查找表：
- $\hat{T}_{\text{CPU}}(L, U)$（包含“无并发拉取”和“全卡持续并发拉取”两种争用状态）；
- $\hat{T}_{\text{GPU}}(L, U)$；
- $\hat{T}_{\text{fetch}}(F \mid L_c, U_c)$（给定当前 CPU 负载下的专家搬运耗时）。

为避免大 Batch 下 $(L, U)$ 组合爆炸（如 DSV4-Flash 在 $b=32, k=6, |E|=256$ 时有 18,048 个可行对），论文利用固定 $U$ 时耗时随 $L$ 近似线性增长的特性，对 $b > 8$ 采用**四点线性回归外推**，全配置平均 WAPE 仅 **1.99%**。

### 3.3 在线观测与阶段自适应调度（Decode vs. Prefill）

由于推理过程中不同任务、不同 Batch Size 的唯一专家数 $U$ 与单专家负载 $L$ 波动极大（例如 Batch=20 时 ShareGPT 激活的唯一专家数是 AIME 的 3.6 倍），AdaOffload 引入低开销的在线插桩（采样前向开销 1.3%–6.6%，平均 4.04%），记录各层缓存缺失专家与负载分布，并在后台异步运行策略求解器（平均耗时 4.1 ms，不阻塞主推理流，且兼容 CUDA Graph）：

- **Decode 阶段（自适应选择搬运比例 $q$）**：
  将缓存缺失专家按优先级（如 MRU 或高负载优先）排序，决策将比例 $q \in Q = \{0, 1/64, 2/64, \dots, 1\}$ 的缺失专家经 PCIe 拉到 GPU 算，其余留在 CPU 算，使得各层估计总耗时之和最小：

$$
a^* = \arg\min_{a \in \mathcal{A}} \sum_{\ell=1}^{N_{\text{layers}}} \hat{T}_\ell(\mathcal{S} \mid a), \qquad \mathcal{A} = \{\text{hybrid}(q) : q \in Q\}
$$

- **Prefill 阶段（在“混合执行”与“全层流式预取”间自适应切换）**：
  - **长 Prefill**：大量 Token 几乎会激活所有专家，因此直接采用**下一层全量专家预取（`prefetch`）**，把全层权重 H2D 传输与当前层 GPU 计算重叠：

$$
T_{\text{MoE,prefetch}} = \max\!\left(T_{\text{exec}, g},\; \frac{\sum_{e \in E} S_e}{\text{HtoDBW}}\right)
$$

  - **短 Prefill**：全量预取搬运开销过高，切回 `hybrid(q)` 混合执行以降低 TTFT。策略空间统一为 $\mathcal{A} = \{\text{prefetch}\} \cup \{\text{hybrid}(q) : q \in Q\}$（实测在 Mibura 和 NVIDIA 平台上分别在约 300 / 400 tokens 处自动切换为全层预取）。

---

## 4. Baseline 与实验设置

### 4.1 硬件平台（Table 2 + B200）

论文共在 **5 套异构多卡平台** 上进行了评估（4 套主力平台用于端到端对比，另加 1 套双卡 B200 跑 753B 模型），覆盖不同的 GPU 算力、卡数、CPU 能力、PCIe 代际以及同/异 PCIe Switch 拓扑：

| 平台名称 | GPU 配置 | GPU 实测算力 (TFLOP/s) | CPU 配置（核心数） | CPU 实测算力 (TFLOP/s) | Host DRAM | 单路 PCIe 带宽 | 实测聚合 H2D 带宽 |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :---: |
| **Mibura** | L4 × 4 | 3.390 | Xeon 4410Y (24) | 0.428 | 256 GiB | Gen4 (32 GB/s) | 98.0 GB/s |
| **GCP** | L4 × 8 | 6.317 | Xeon (48) | 0.510 | 402 GiB | Gen3 (16 GB/s) | 33.3 GB/s |
| **NVIDIA** | PRO 6000 × 2（异 Switch） | 6.829 | TR PRO 7955WX (16) | 0.314 | 480 GiB | Gen5 (64 GB/s) | 103.2 GB/s |
| **AWS** | PRO 6000 × 2（同 Switch） | 8.751 | Xeon 8559C (24) | 0.463 | 500 GiB | Gen5 (64 GB/s) | 50.8 GB/s |
| **B200 节点** | B200 × 2（共 360 GiB HBM） | — | — | — | — | — | 仅用于 GLM-5.2 (753B) 评测 |

### 4.2 测试模型、负载与统一公平设置

- **测试模型**（所有对比系统保持权重、量化格式完全一致，并统一预留**一半可用 GPU 显存**作为专家缓存）：

| 模型 | 专家量化格式 | 总参数 / 激活参数 | Top-k | 专家权重 | 非专家权重 | 总权重大小 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **DeepSeek-V4-Flash**（主力） | MXFP4 | 284B / 13B | Top-6 | 137.06 GiB | 8.24 GiB | 145.30 GiB |
| **GLM-5.3-Flash** | NVFP4 | 320B / 18B | Top-8 | 159.47 GiB | 16.62 GiB | 176.09 GiB |
| **GLM-5.2** | NVFP4 | 753B / 40B | Top-8 | 379.69 GiB | 34.65 GiB | 414.34 GiB |

- **测试负载与指标**：
  - **数学推理（Decode 密集）**：AIME24 + AIME25，单轮长输出，中位输入 206 tokens（p99 为 495），中位输出 4032 tokens（p99 为 23902）。
  - **Agent 编程（多轮长上下文）**：SWE-bench Verified + Claude Code，多轮工具调用（以并发 8 为例，初始任务描述中位长度 9339 tokens，后续工具返回中位 332 tokens，每轮输出中位 155 tokens）。
  - **并发与指标**：并发度 $C \in \{1, 4, 8\}$，核心指标为 **Decode 吞吐（tok/s）** 与 **平均 TTFT（s）**。

### 4.3 Baseline 介绍与横向对比

论文选择了三个主流支持多卡的 SOTA 混合卸载系统作为 Baseline：

| 系统 | 硬件感知 | Batch 感知 | 多卡支持 | 多卡并行方式 | 核心特点与局限 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **KTransformers**（集成 SGLang 后端） | ✗ | ✗ | ✓ | **TP** | CPU 算子高度优化，但 Decode 阶段 CPU–GPU 专家划分**静态固定**，加卡无法转化为 Decode 加速，且 Prefill 缺少向全层预取的自适应切换。 |
| **llama.cpp** | ✗ | ✗ | ✓ | **PP** | 默认多卡采用流水线并行（PP）与静态卸载，中低并发下气泡大；多轮 Agent 场景中频繁触发 Prefix Cache 失效导致反复长 Prefill。 |
| **Ollama** | ✗ | ✗ | ✓ | **PP** | 同样基于默认 PP 与静态划分，单轮推理表现接近 llama.cpp，但在高并发 Agent 编程场景下长 Prefill 严重阻塞，几乎全部会话触发 30 分钟超时。 |
| **AdaOffload (Ours)** | ✓ | ✓ | ✓ | **HTP** | 解耦 GPU/CPU TP 域 + 离线争用建模 + 在线自适应调节 $q$ 与 Prefill 预取切换。 |

#### 对比 1：数学推理端到端性能（AIME, DeepSeek-V4-Flash）

![AIME 数学推理端到端对比](/images/adaoffload/fig7-aime-e2e.png)

*图 3（原论文 Figure 7）：四套平台、三种并发（左至右 C=1, 4, 8）下 AIME 任务的 Decode 吞吐与平均 TTFT 对比。*

- **整体优势**：在 4 套平台上，AdaOffload 相比最强 Baseline，在并发 `C = 1 / 4 / 8` 下平均 Decode 吞吐分别提升 **1.30× / 1.88× / 2.47×**，平均 TTFT 分别降低 **41% / 57% / 67%**；
- **对比各 Baseline 表现**：
  - **C=1 时**：KTransformers 在弱 GPU 平台（Mibura、GCP）优于 llama.cpp/Ollama，而在高带宽平台（NVIDIA、AWS）反被 llama.cpp/Ollama 超越；AdaOffload 凭借动态 $q$ 在所有平台全面领先；
  - **C=4 / C=8 时**：随着 Batch 增大，KTransformers 的静态划分使 CPU 彻底成为瓶颈（例如 Mibura 上从 C=1 的 `18.7` 跌至 C=8 的 `17.3 tok/s`），而 AdaOffload 动态提高搬运与协同比例，在 NVIDIA 平台上冲到 **`139.9 tok/s`**（最强 Baseline 仅 `49.0 tok/s`），TTFT 稳定在 **`1.0–1.6s`**。
- **自适应策略逼近理论最优**：对比暴力穷举固定 $q$ 的最优/最差策略，AdaOffload 在 C=1 和 C=8 时分别达到最优固定策略吞吐的 **94.8%** 和 **99.2%**，超过最差固定策略 **49.1%** 和 **33.9%**。

#### 对比 2：Agent 编程端到端性能（SWE-bench Verified）

![Agent 编程任务端到端对比](/images/adaoffload/fig8-coding-e2e.png)

*图 4（原论文 Figure 8）：四套平台、并发 C=1, 4, 8 下 SWE-bench 编程任务的 Decode 吞吐与可见 TTFT 对比（`×` 表示触发 30 分钟超时）。*

- **核心差距在长 Prefill 与前缀缓存**：中低并发下，AdaOffload 的 Decode 吞吐平均提升 **4.82×**；
- **Baseline 集体雪崩**：Ollama 除 C=1 外几乎全部触发 30 分钟超时；并发升至 C=4/8 时，KTransformers 与 llama.cpp 因 Prefix Cache 缺失与低效 Prefill，平均 TTFT 飙升至 **30s～335s**，整体 Decode 吞吐跌至个位数（如 C=8 时 llama.cpp 仅 `0.75–5.7 tok/s`，KTransformers 仅 `5.6–9.4 tok/s`）；而 AdaOffload 靠动态切换全层预取将 TTFT 压在 **`1.6–6.4s`**，吞吐维持在 **`40.1–70.2 tok/s`**。

#### 对比 3：多卡扩展性对比（1 → 8 张 GCP L4）

![多卡扩展性对比](/images/adaoffload/fig11-scalability.png)

*图 5（原论文 Figure 11）：GCP 平台 1/2/4/8 张 L4 卡在 C=8 AIME 负载下的 Decode 吞吐与 TTFT 扩展曲线。*

- **KTransformers（静态 TP）**：Decode 吞吐出现**负扩展**（1 卡 `15.5` → 2 卡 `12.3` → 4 卡 `11.2` → 8 卡 `9.4 tok/s`），原因正是固定 CPU–GPU 专家划分让新增 GPU 算力完全闲置；
- **AdaOffload (offload-only，关闭 CPU 算力)**：1 卡时因纯靠 PCIe 搬运极慢（仅 `4.0 tok/s`，TTFT 高达 `45.4s`），直到 8 卡聚合带宽上来才达到 `86.2 tok/s`，在 1–4 卡区间浪费了宝贵的 CPU 算力；
- **AdaOffload (adaptive)**：完整结合 HTP 与自适应调度，Decode 吞吐从 1 卡 **`28.5 tok/s`** 平滑扩展至 8 卡 **`90.8 tok/s`**（领先 KTransformers **1.84×–9.61×**），TTFT 从 **`21.2s`** 降至 **`1.9s`**（提速 **1.14×–3.67×**）。

#### 对比 4：跨模型与高端 GPU 泛化能力

- **GLM-5.3-Flash（320B, NVFP4, Top-8）**：相比 llama.cpp 和 Ollama（KTransformers 尚无官方 FP4 支持），C=1/4/8 平均 Decode 吞吐提升 **3.86× / 7.64× / 9.78×**，平均 TTFT 降低 **79.6% / 70.0% / 83.9%**；
- **GLM-5.2（753B, NVFP4）on B200 × 2**：总权重 414 GiB 超过双卡 360 GiB HBM，AdaOffload 相比 llama.cpp 和 Ollama 在 C=1/4/8 下 Decode 吞吐提升 **6.42× / 17.98× / 22.17×**，TTFT 降低 **84.8% / 84.4% / 86.0%**，验证了在昂贵高端卡上也能用 2 卡 + 卸载替代 4 卡全装的成本价值。

---

## 5. 个人思考与后续 Idea（待补充）

::: tip 待补充占位
后续结合我们在 `cn19`（双路 Xeon 5318Y + 4×5090 PCIe 4.0）上的 TP vs. EP 实测数据，进一步补充对本文“低 BS 下 TP 优于 EP”前提的批判性思考与我们的多卡新 Idea。
:::
