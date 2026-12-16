<script setup lang="ts">
import { ref } from 'vue'

type Mode = 'tp' | 'ep' | 'smallep'
const mode = ref<Mode>('tp')

const tabs: { id: Mode; label: string; badge: string }[] = [
  { id: 'tp', label: '1. TP=2（张量并行）', badge: '每层 2× AllReduce · 通信量 ∝ N·D' },
  { id: 'ep', label: '2. Standard EP=2（标准专家并行）', badge: 'MoE 2× All-to-All · 通信量 ∝ N·A·D / S' },
  { id: 'smallep', label: '3. SmallEP=2（小卡 EP 优化）', badge: 'All-Gather + Reduce-Scatter · 通信量 ∝ N·D' }
]
</script>

<template>
  <div class="moe-diag">
    <div class="moe-diag-bar">
      <div class="moe-tabs" role="tablist">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          class="moe-tab"
          :class="{ active: mode === t.id }"
          @click="mode = t.id"
        >
          {{ t.label }}
        </button>
      </div>
      <span class="moe-badge">{{ tabs.find(t => t.id === mode)?.badge }}</span>
    </div>

    <!-- Color Legend -->
    <div class="moe-legend">
      <span class="lg-item"><i class="lg-dot c-attn"></i>Attention</span>
      <span class="lg-item"><i class="lg-dot c-gate"></i>Gate / Sorting / Weighted Sum</span>
      <span class="lg-item"><i class="lg-dot c-shared"></i>Shared Expert</span>
      <span class="lg-item"><i class="lg-dot c-exp"></i>Routed Experts</span>
      <span class="lg-item"><i class="lg-dot c-comm"></i>跨卡集合通信</span>
      <span class="lg-item"><i class="lg-dot c-tok0"></i>GPU0 源 Token</span>
      <span class="lg-item"><i class="lg-dot c-tok1"></i>GPU1 源 Token</span>
    </div>

    <div class="moe-svg-wrap">
      <!-- ==================== MODE 1: TP=2 ==================== -->
      <svg v-show="mode === 'tp'" viewBox="0 0 760 492" class="moe-svg" role="img" aria-label="TP=2 单层完整前向与通信示意图">
        <defs>
          <marker id="arr-dark-tp" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--c-arrow)" />
          </marker>
          <marker id="arr-comm-tp" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--c-comm-stroke)" />
          </marker>
        </defs>

        <!-- Two GPU Lane Backgrounds -->
        <rect x="18" y="8" width="344" height="476" rx="12" fill="var(--c-lane-bg)" stroke="var(--c-lane-bd)" stroke-width="1.4" />
        <text x="190" y="29" text-anchor="middle" fill="var(--c-text)" font-size="13" font-weight="700">GPU 0（持有所有模块的前 1/2 权重分片）</text>

        <rect x="398" y="8" width="344" height="476" rx="12" fill="var(--c-lane-bg)" stroke="var(--c-lane-bd)" stroke-width="1.4" />
        <text x="570" y="29" text-anchor="middle" fill="var(--c-text)" font-size="13" font-weight="700">GPU 1（持有所有模块的后 1/2 权重分片）</text>

        <!-- Input [N, D] + RMSNorm -->
        <rect x="92" y="40" width="196" height="28" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.3" />
        <text x="190" y="58" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Input [N, D] + RMSNorm</text>

        <rect x="472" y="40" width="196" height="28" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.3" />
        <text x="570" y="58" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Input [N, D] + RMSNorm</text>

        <line x1="190" y1="68" x2="190" y2="83" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-tp)" />
        <line x1="570" y1="68" x2="570" y2="83" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-tp)" />

        <!-- Attention (Blue) -->
        <rect x="42" y="85" width="296" height="44" rx="8" fill="var(--c-attn-bg)" stroke="var(--c-attn-bd)" stroke-width="1.5" />
        <text x="190" y="103" text-anchor="middle" fill="var(--c-attn-tx)" font-size="12.5" font-weight="700">Attention（前 1/2 Heads · KV Cache 均分）</text>
        <text x="190" y="120" text-anchor="middle" fill="var(--c-sub)" font-size="11.5">QKV 列切 → FlashAttn → O_proj 行切（局部和）</text>

        <rect x="422" y="85" width="296" height="44" rx="8" fill="var(--c-attn-bg)" stroke="var(--c-attn-bd)" stroke-width="1.5" />
        <text x="570" y="103" text-anchor="middle" fill="var(--c-attn-tx)" font-size="12.5" font-weight="700">Attention（后 1/2 Heads · KV Cache 均分）</text>
        <text x="570" y="120" text-anchor="middle" fill="var(--c-sub)" font-size="11.5">QKV 列切 → FlashAttn → O_proj 行切（局部和）</text>

        <line x1="190" y1="129" x2="190" y2="144" stroke="var(--c-comm-stroke)" stroke-width="1.6" marker-end="url(#arr-comm-tp)" />
        <line x1="570" y1="129" x2="570" y2="144" stroke="var(--c-comm-stroke)" stroke-width="1.6" marker-end="url(#arr-comm-tp)" />

        <!-- Comm 1: AllReduce -->
        <rect x="42" y="146" width="676" height="36" rx="9" fill="var(--c-comm-bg)" stroke="var(--c-comm-stroke)" stroke-width="1.6" />
        <text x="380" y="162" text-anchor="middle" fill="var(--c-comm-tx)" font-size="12.5" font-weight="700">跨卡通信 ①：AllReduce（汇总全卡 Attention 输出）</text>
        <text x="380" y="177" text-anchor="middle" fill="var(--c-sub)" font-size="11">两卡同步后均持有完整 Attention 输出 [N, D]</text>

        <line x1="190" y1="182" x2="190" y2="197" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-tp)" />
        <line x1="570" y1="182" x2="570" y2="197" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-tp)" />

        <!-- Residual + Post-Attn RMSNorm -->
        <rect x="78" y="199" width="224" height="26" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.2" />
        <text x="190" y="216" text-anchor="middle" fill="var(--c-text)" font-size="12">Residual Add + Post-Attn RMSNorm</text>

        <rect x="458" y="199" width="224" height="26" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.2" />
        <text x="570" y="216" text-anchor="middle" fill="var(--c-text)" font-size="12">Residual Add + Post-Attn RMSNorm</text>

        <!-- Split arrows to Shared Expert & Gate/Routed -->
        <line x1="126" y1="225" x2="88" y2="244" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />
        <line x1="224" y1="225" x2="250" y2="244" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />
        <line x1="506" y1="225" x2="468" y2="244" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />
        <line x1="604" y1="225" x2="630" y2="244" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />

        <!-- Shared Expert (Teal, TP sliced) -->
        <rect x="30" y="246" width="112" height="122" rx="8" fill="var(--c-shared-bg)" stroke="var(--c-shared-bd)" stroke-width="1.5" />
        <text x="86" y="274" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Shared Expert</text>
        <text x="86" y="293" text-anchor="middle" fill="var(--c-sub)" font-size="11.5">(前 1/2 分片)</text>
        <text x="86" y="315" text-anchor="middle" fill="var(--c-sub)" font-size="11">Gate/Up 列切</text>
        <text x="86" y="333" text-anchor="middle" fill="var(--c-sub)" font-size="11">SiLU 逐元素乘</text>
        <text x="86" y="351" text-anchor="middle" fill="var(--c-sub)" font-size="11">Down 行切</text>

        <rect x="410" y="246" width="112" height="122" rx="8" fill="var(--c-shared-bg)" stroke="var(--c-shared-bd)" stroke-width="1.5" />
        <text x="466" y="274" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Shared Expert</text>
        <text x="466" y="293" text-anchor="middle" fill="var(--c-sub)" font-size="11.5">(后 1/2 分片)</text>
        <text x="466" y="315" text-anchor="middle" fill="var(--c-sub)" font-size="11">Gate/Up 列切</text>
        <text x="466" y="333" text-anchor="middle" fill="var(--c-sub)" font-size="11">SiLU 逐元素乘</text>
        <text x="466" y="351" text-anchor="middle" fill="var(--c-sub)" font-size="11">Down 行切</text>

        <!-- Gate (Rose) + Routed Experts (Indigo/White) + Weighted Sum (Rose) -->
        <rect x="154" y="246" width="196" height="26" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="252" y="263" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">Gate / Router（全副本 Top-k）</text>
        <line x1="252" y1="272" x2="252" y2="284" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />

        <rect x="154" y="286" width="196" height="48" rx="8" fill="var(--c-exp-bg)" stroke="var(--c-exp-bd)" stroke-width="1.5" />
        <text x="252" y="305" text-anchor="middle" fill="var(--c-exp-tx)" font-size="12" font-weight="700">E1, E2, E3, E4（各切前 1/2）</text>
        <text x="252" y="323" text-anchor="middle" fill="var(--c-sub)" font-size="11">Gate/Up 列切 → SiLU → Down 行切</text>
        <line x1="252" y1="334" x2="252" y2="344" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />

        <rect x="154" y="346" width="196" height="22" rx="5" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.3" />
        <text x="252" y="361" text-anchor="middle" fill="var(--c-gate-tx)" font-size="11.5" font-weight="600">本地 Weighted Sum（得部分和）</text>

        <!-- GPU 1 Gate + Routed + Weighted Sum -->
        <rect x="534" y="246" width="196" height="26" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="632" y="263" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">Gate / Router（全副本 Top-k）</text>
        <line x1="632" y1="272" x2="632" y2="284" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />

        <rect x="534" y="286" width="196" height="48" rx="8" fill="var(--c-exp-bg)" stroke="var(--c-exp-bd)" stroke-width="1.5" />
        <text x="632" y="305" text-anchor="middle" fill="var(--c-exp-tx)" font-size="12" font-weight="700">E1, E2, E3, E4（各切后 1/2）</text>
        <text x="632" y="323" text-anchor="middle" fill="var(--c-sub)" font-size="11">Gate/Up 列切 → SiLU → Down 行切</text>
        <line x1="632" y1="334" x2="632" y2="344" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-tp)" />

        <rect x="534" y="346" width="196" height="22" rx="5" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.3" />
        <text x="632" y="361" text-anchor="middle" fill="var(--c-gate-tx)" font-size="11.5" font-weight="600">本地 Weighted Sum（得部分和）</text>

        <!-- Merge arrows to Comm 2 -->
        <line x1="86" y1="368" x2="174" y2="386" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-tp)" />
        <line x1="252" y1="368" x2="210" y2="386" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-tp)" />
        <line x1="466" y1="368" x2="554" y2="386" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-tp)" />
        <line x1="632" y1="368" x2="590" y2="386" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-tp)" />

        <!-- Comm 2: AllReduce -->
        <rect x="42" y="388" width="676" height="36" rx="9" fill="var(--c-comm-bg)" stroke="var(--c-comm-stroke)" stroke-width="1.6" />
        <text x="380" y="404" text-anchor="middle" fill="var(--c-comm-tx)" font-size="12.5" font-weight="700">跨卡通信 ②：AllReduce（合并 Shared + Routed 局部和）</text>
        <text x="380" y="419" text-anchor="middle" fill="var(--c-sub)" font-size="11">通信量仅与 [N, D] 成正比，与激活专家数 A 无关</text>

        <line x1="190" y1="424" x2="190" y2="439" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-tp)" />
        <line x1="570" y1="424" x2="570" y2="439" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-tp)" />

        <!-- Output -->
        <rect x="92" y="441" width="196" height="28" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.3" />
        <text x="190" y="459" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Residual Add → Output [N, D]</text>
        <rect x="472" y="441" width="196" height="28" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.3" />
        <text x="570" y="459" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Residual Add → Output [N, D]</text>
      </svg>

      <!-- ==================== MODE 2: STANDARD EP=2 ==================== -->
      <svg v-show="mode === 'ep'" viewBox="0 0 760 568" class="moe-svg" role="img" aria-label="Standard EP=2 单层完整前向与通信示意图">
        <defs>
          <marker id="arr-dark-ep" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--c-arrow)" />
          </marker>
          <marker id="arr-comm-ep" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--c-comm-stroke)" />
          </marker>
        </defs>

        <!-- GPU 0 & GPU 1 green lanes -->
        <rect x="18" y="8" width="344" height="552" rx="12" fill="var(--c-lane-bg)" stroke="var(--c-lane-bd)" stroke-width="1.4" />
        <text x="190" y="29" text-anchor="middle" fill="var(--c-text)" font-size="13" font-weight="700">GPU 0（托管完整专家 E1, E2）</text>

        <rect x="398" y="8" width="344" height="552" rx="12" fill="var(--c-lane-bg)" stroke="var(--c-lane-bd)" stroke-width="1.4" />
        <text x="570" y="29" text-anchor="middle" fill="var(--c-text)" font-size="13" font-weight="700">GPU 1（托管完整专家 E3, E4）</text>

        <!-- Input tokens [N/2, D] colored by origin -->
        <rect x="92" y="40" width="196" height="26" rx="6" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" stroke-width="1.4" />
        <text x="190" y="57" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Tokens [N/2, D] + RMSNorm</text>

        <rect x="472" y="40" width="196" height="26" rx="6" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" stroke-width="1.4" />
        <text x="570" y="57" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Tokens [N/2, D] + RMSNorm</text>

        <line x1="190" y1="66" x2="190" y2="79" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-ep)" />
        <line x1="570" y1="66" x2="570" y2="79" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-ep)" />

        <!-- Attention (Blue) -->
        <rect x="40" y="81" width="300" height="40" rx="8" fill="var(--c-attn-bg)" stroke="var(--c-attn-bd)" stroke-width="1.5" />
        <text x="190" y="98" text-anchor="middle" fill="var(--c-attn-tx)" font-size="12" font-weight="700">Attention（DP 零通信 / CP Pass-KV）</text>
        <text x="190" y="114" text-anchor="middle" fill="var(--c-sub)" font-size="11">独立处理本卡 N/2 tokens（若用 TP-Attn 则有 AllReduce）</text>

        <rect x="420" y="81" width="300" height="40" rx="8" fill="var(--c-attn-bg)" stroke="var(--c-attn-bd)" stroke-width="1.5" />
        <text x="570" y="98" text-anchor="middle" fill="var(--c-attn-tx)" font-size="12" font-weight="700">Attention（DP 零通信 / CP Pass-KV）</text>
        <text x="570" y="114" text-anchor="middle" fill="var(--c-sub)" font-size="11">独立处理本卡 N/2 tokens（可选 Ring Pass-KV）</text>

        <line x1="340" y1="101" x2="420" y2="101" stroke="var(--c-attn-bd)" stroke-width="1.5" stroke-dasharray="4 3" />
        <text x="380" y="95" text-anchor="middle" fill="var(--c-attn-tx)" font-size="10.5" font-weight="600">CP: KV</text>

        <!-- Residual + Post-Attn RMSNorm -->
        <rect x="82" y="131" width="216" height="24" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.2" />
        <text x="190" y="147" text-anchor="middle" fill="var(--c-text)" font-size="11.5">Residual Add + Post-Attn RMSNorm</text>
        <rect x="462" y="131" width="216" height="24" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.2" />
        <text x="570" y="147" text-anchor="middle" fill="var(--c-text)" font-size="11.5">Residual Add + Post-Attn RMSNorm</text>

        <!-- Shared Expert side branch (Teal, full replica) -->
        <rect x="28" y="168" width="90" height="316" rx="8" fill="var(--c-shared-bg)" stroke="var(--c-shared-bd)" stroke-width="1.5" />
        <text x="73" y="310" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Shared</text>
        <text x="73" y="328" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Expert</text>
        <text x="73" y="348" text-anchor="middle" fill="var(--c-sub)" font-size="11">完整副本</text>
        <text x="73" y="364" text-anchor="middle" fill="var(--c-sub)" font-size="11">本地零通信</text>

        <rect x="642" y="168" width="90" height="316" rx="8" fill="var(--c-shared-bg)" stroke="var(--c-shared-bd)" stroke-width="1.5" />
        <text x="687" y="310" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Shared</text>
        <text x="687" y="328" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Expert</text>
        <text x="687" y="348" text-anchor="middle" fill="var(--c-sub)" font-size="11">完整副本</text>
        <text x="687" y="364" text-anchor="middle" fill="var(--c-sub)" font-size="11">本地零通信</text>

        <!-- Gate + Sorting (Rose) -->
        <rect x="132" y="168" width="214" height="24" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="239" y="184" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">Gate → Sorting（按 E1/2/3/4 排序）</text>

        <rect x="414" y="168" width="214" height="24" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="521" y="184" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">Gate → Sorting（按 E1/2/3/4 排序）</text>

        <!-- Comm 1: All-to-All Dispatch translucent box (just like Fig. 6a!) -->
        <rect x="132" y="204" width="496" height="106" rx="10" fill="var(--c-comm-bg)" stroke="var(--c-comm-stroke)" stroke-width="1.6" />
        <text x="380" y="254" text-anchor="middle" fill="var(--c-comm-tx)" font-size="12.5" font-weight="700">All-to-All Dispatch</text>
        <text x="380" y="270" text-anchor="middle" fill="var(--c-sub)" font-size="11">每链路 ≈ (N·A·D)/S</text>

        <!-- Pre-dispatch buckets: GPU 0 (peach) & GPU 1 (lavender) -->
        <g>
          <rect x="176" y="212" width="126" height="32" rx="5" fill="var(--c-bg-card)" stroke="var(--c-norm-bd)" stroke-width="1" />
          <rect x="180" y="215" width="26" height="14" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <rect x="210" y="215" width="26" height="17" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <rect x="240" y="215" width="26" height="12" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <rect x="270" y="215" width="26" height="15" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <text x="193" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">1</text>
          <text x="223" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">2</text>
          <text x="253" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">3</text>
          <text x="283" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">4</text>

          <rect x="458" y="212" width="126" height="32" rx="5" fill="var(--c-bg-card)" stroke="var(--c-norm-bd)" stroke-width="1" />
          <rect x="462" y="215" width="26" height="16" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <rect x="492" y="215" width="26" height="11" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <rect x="522" y="215" width="26" height="17" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <rect x="552" y="215" width="26" height="14" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <text x="475" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">1</text>
          <text x="505" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">2</text>
          <text x="535" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">3</text>
          <text x="565" y="241" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">4</text>
        </g>

        <!-- Crossing Dispatch arrows -->
        <line x1="276" y1="244" x2="486" y2="274" stroke="var(--c-comm-stroke)" stroke-width="1.6" marker-end="url(#arr-comm-ep)" />
        <line x1="484" y1="244" x2="274" y2="274" stroke="var(--c-comm-stroke)" stroke-width="1.6" marker-end="url(#arr-comm-ep)" />

        <!-- Post-dispatch buckets: mixed peach + lavender! -->
        <g>
          <rect x="196" y="274" width="86" height="30" rx="5" fill="var(--c-bg-card)" stroke="var(--c-norm-bd)" stroke-width="1" />
          <rect x="202" y="277" width="16" height="14" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <rect x="220" y="277" width="16" height="14" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <rect x="242" y="277" width="16" height="14" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <rect x="260" y="277" width="16" height="14" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <text x="219" y="301" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">E1</text>
          <text x="259" y="301" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">E2</text>

          <rect x="478" y="274" width="86" height="30" rx="5" fill="var(--c-bg-card)" stroke="var(--c-norm-bd)" stroke-width="1" />
          <rect x="484" y="277" width="16" height="14" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <rect x="502" y="277" width="16" height="14" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <rect x="524" y="277" width="16" height="14" rx="2" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" />
          <rect x="542" y="277" width="16" height="14" rx="2" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" />
          <text x="501" y="301" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">E3</text>
          <text x="541" y="301" text-anchor="middle" fill="var(--c-sub)" font-size="10.5">E4</text>
        </g>

        <!-- Local Whole Experts -->
        <rect x="148" y="322" width="182" height="34" rx="8" fill="var(--c-exp-bg)" stroke="var(--c-exp-bd)" stroke-width="1.6" />
        <text x="239" y="344" text-anchor="middle" fill="var(--c-exp-tx)" font-size="12.5" font-weight="700">完整专家：E1 ~ E2</text>

        <rect x="430" y="322" width="182" height="34" rx="8" fill="var(--c-exp-bg)" stroke="var(--c-exp-bd)" stroke-width="1.6" />
        <text x="521" y="344" text-anchor="middle" fill="var(--c-exp-tx)" font-size="12.5" font-weight="700">完整专家：E3 ~ E4</text>

        <line x1="239" y1="310" x2="239" y2="320" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-ep)" />
        <line x1="521" y1="310" x2="521" y2="320" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-ep)" />

        <!-- Comm 2: All-to-All Combine box -->
        <rect x="132" y="368" width="496" height="72" rx="10" fill="var(--c-comm-bg)" stroke="var(--c-comm-stroke)" stroke-width="1.6" />
        <text x="380" y="395" text-anchor="middle" fill="var(--c-comm-tx)" font-size="12.5" font-weight="700">All-to-All Combine（回传各自源卡）</text>
        <text x="380" y="411" text-anchor="middle" fill="var(--c-sub)" font-size="11">每链路再传 ≈ (N·A·D)/S（按 A 份未归约结果回传）</text>
        <line x1="264" y1="376" x2="496" y2="430" stroke="var(--c-comm-stroke)" stroke-width="1.6" marker-end="url(#arr-comm-ep)" />
        <line x1="496" y1="376" x2="264" y2="430" stroke="var(--c-comm-stroke)" stroke-width="1.6" marker-end="url(#arr-comm-ep)" />

        <line x1="239" y1="356" x2="239" y2="366" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-ep)" />
        <line x1="521" y1="356" x2="521" y2="366" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-ep)" />

        <!-- Weighted Sum (Rose) -->
        <rect x="148" y="454" width="182" height="28" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="239" y="472" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">Weighted Sum + Shared</text>

        <rect x="430" y="454" width="182" height="28" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="521" y="472" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">Weighted Sum + Shared</text>

        <line x1="239" y1="440" x2="239" y2="452" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-ep)" />
        <line x1="521" y1="440" x2="521" y2="452" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-ep)" />

        <!-- Output [N/2, D] -->
        <rect x="82" y="504" width="216" height="28" rx="6" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" stroke-width="1.4" />
        <text x="190" y="522" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Residual Add → Output [N/2, D]</text>

        <rect x="462" y="504" width="216" height="28" rx="6" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" stroke-width="1.4" />
        <text x="570" y="522" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Residual Add → Output [N/2, D]</text>
      </svg>

      <!-- ==================== MODE 3: SMALLEP=2 ==================== -->
      <svg v-show="mode === 'smallep'" viewBox="0 0 760 546" class="moe-svg" role="img" aria-label="SmallEP=2 单层完整前向与通信示意图">
        <defs>
          <marker id="arr-dark-se" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--c-arrow)" />
          </marker>
          <marker id="arr-comm-se" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--c-comm-stroke)" />
          </marker>
        </defs>

        <!-- Two GPU lanes -->
        <rect x="18" y="8" width="344" height="530" rx="12" fill="var(--c-lane-bg)" stroke="var(--c-lane-bd)" stroke-width="1.4" />
        <text x="190" y="29" text-anchor="middle" fill="var(--c-text)" font-size="13" font-weight="700">GPU 0（托管 E1, E2 · 适合小 EP: S ≤ A）</text>

        <rect x="398" y="8" width="344" height="530" rx="12" fill="var(--c-lane-bg)" stroke="var(--c-lane-bd)" stroke-width="1.4" />
        <text x="570" y="29" text-anchor="middle" fill="var(--c-text)" font-size="13" font-weight="700">GPU 1（托管 E3, E4 · 适合小 EP: S ≤ A）</text>

        <!-- Attention + Norm -->
        <rect x="40" y="42" width="300" height="44" rx="8" fill="var(--c-attn-bg)" stroke="var(--c-attn-bd)" stroke-width="1.5" />
        <text x="190" y="60" text-anchor="middle" fill="var(--c-attn-tx)" font-size="12" font-weight="700">RMSNorm → Attention (DP/CP) → Residual</text>
        <text x="190" y="77" text-anchor="middle" fill="var(--c-sub)" font-size="11.5">产出本地 Tokens [N/2, D]（橙色源）</text>

        <rect x="420" y="42" width="300" height="44" rx="8" fill="var(--c-attn-bg)" stroke="var(--c-attn-bd)" stroke-width="1.5" />
        <text x="570" y="60" text-anchor="middle" fill="var(--c-attn-tx)" font-size="12" font-weight="700">RMSNorm → Attention (DP/CP) → Residual</text>
        <text x="570" y="77" text-anchor="middle" fill="var(--c-sub)" font-size="11.5">产出本地 Tokens [N/2, D]（紫色源）</text>

        <!-- Shared Expert side columns (Teal) -->
        <rect x="28" y="102" width="90" height="360" rx="8" fill="var(--c-shared-bg)" stroke="var(--c-shared-bd)" stroke-width="1.5" />
        <text x="73" y="268" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Shared</text>
        <text x="73" y="286" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Expert</text>
        <text x="73" y="306" text-anchor="middle" fill="var(--c-sub)" font-size="11">只算本地</text>
        <text x="73" y="322" text-anchor="middle" fill="var(--c-sub)" font-size="11">N/2 tokens</text>

        <rect x="642" y="102" width="90" height="360" rx="8" fill="var(--c-shared-bg)" stroke="var(--c-shared-bd)" stroke-width="1.5" />
        <text x="687" y="268" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Shared</text>
        <text x="687" y="286" text-anchor="middle" fill="var(--c-shared-tx)" font-size="12" font-weight="700">Expert</text>
        <text x="687" y="306" text-anchor="middle" fill="var(--c-sub)" font-size="11">只算本地</text>
        <text x="687" y="322" text-anchor="middle" fill="var(--c-sub)" font-size="11">N/2 tokens</text>

        <!-- Comm 1: All-Gather -->
        <rect x="132" y="102" width="496" height="38" rx="9" fill="var(--c-comm-bg)" stroke="var(--c-comm-stroke)" stroke-width="1.6" />
        <text x="380" y="119" text-anchor="middle" fill="var(--c-comm-tx)" font-size="12.5" font-weight="700">SmallEP 通信 ①：All-Gather（广播未排序 Token → [N, D]）</text>
        <text x="380" y="134" text-anchor="middle" fill="var(--c-sub)" font-size="11">通信量固定为 N·D（不再乘以激活专家数 A！）</text>

        <line x1="239" y1="86" x2="239" y2="100" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-se)" />
        <line x1="521" y1="86" x2="521" y2="100" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-se)" />

        <!-- Replicated Gate + Sorting + Drop non-local -->
        <rect x="136" y="156" width="206" height="46" rx="7" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="239" y="175" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">全量 Gate + Sorting ([N, D])</text>
        <text x="239" y="193" text-anchor="middle" fill="var(--c-sub)" font-size="11">仅留 E1~E2 的 Token，直接丢弃 E3/E4 (×)</text>

        <rect x="418" y="156" width="206" height="46" rx="7" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.4" />
        <text x="521" y="175" text-anchor="middle" fill="var(--c-gate-tx)" font-size="12" font-weight="700">全量 Gate + Sorting ([N, D])</text>
        <text x="521" y="193" text-anchor="middle" fill="var(--c-sub)" font-size="11">仅留 E3~E4 的 Token，直接丢弃 E1/E2 (×)</text>

        <line x1="239" y1="140" x2="239" y2="154" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-se)" />
        <line x1="521" y1="140" x2="521" y2="154" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-se)" />

        <!-- Local Whole Experts -->
        <rect x="148" y="218" width="182" height="34" rx="8" fill="var(--c-exp-bg)" stroke="var(--c-exp-bd)" stroke-width="1.6" />
        <text x="239" y="240" text-anchor="middle" fill="var(--c-exp-tx)" font-size="12.5" font-weight="700">完整专家：E1 ~ E2</text>

        <rect x="430" y="218" width="182" height="34" rx="8" fill="var(--c-exp-bg)" stroke="var(--c-exp-bd)" stroke-width="1.6" />
        <text x="521" y="240" text-anchor="middle" fill="var(--c-exp-tx)" font-size="12.5" font-weight="700">完整专家：E3 ~ E4</text>

        <line x1="239" y1="202" x2="239" y2="216" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-se)" />
        <line x1="521" y1="202" x2="521" y2="216" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-se)" />

        <!-- Local Weighted Sum (Rose) -->
        <rect x="148" y="266" width="182" height="24" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.3" />
        <text x="239" y="282" text-anchor="middle" fill="var(--c-gate-tx)" font-size="11.5" font-weight="700">本地提前 Weighted Sum</text>

        <rect x="430" y="266" width="182" height="24" rx="6" fill="var(--c-gate-bg)" stroke="var(--c-gate-bd)" stroke-width="1.3" />
        <text x="521" y="282" text-anchor="middle" fill="var(--c-gate-tx)" font-size="11.5" font-weight="700">本地提前 Weighted Sum</text>

        <line x1="239" y1="252" x2="239" y2="264" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-se)" />
        <line x1="521" y1="252" x2="521" y2="264" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-se)" />

        <!-- Partial Sum [N, D] -->
        <rect x="148" y="304" width="182" height="40" rx="7" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" stroke-width="1.4" />
        <text x="239" y="321" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="700">Partial Sum [N, D]</text>
        <text x="239" y="337" text-anchor="middle" fill="var(--c-sub)" font-size="11">E1~E2 压缩为单份部分和</text>

        <rect x="430" y="304" width="182" height="40" rx="7" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" stroke-width="1.4" />
        <text x="521" y="321" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="700">Partial Sum [N, D]</text>
        <text x="521" y="337" text-anchor="middle" fill="var(--c-sub)" font-size="11">E3~E4 压缩为单份部分和</text>

        <line x1="239" y1="290" x2="239" y2="302" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-se)" />
        <line x1="521" y1="290" x2="521" y2="302" stroke="var(--c-arrow)" stroke-width="1.4" marker-end="url(#arr-dark-se)" />

        <!-- Comm 2: All-to-All & Reduce -->
        <rect x="132" y="360" width="496" height="40" rx="9" fill="var(--c-comm-bg)" stroke="var(--c-comm-stroke)" stroke-width="1.6" />
        <text x="380" y="378" text-anchor="middle" fill="var(--c-comm-tx)" font-size="12.5" font-weight="700">SmallEP 通信 ②：All-to-All &amp; Reduce（Reduce-Scatter）</text>
        <text x="380" y="393" text-anchor="middle" fill="var(--c-sub)" font-size="11">归约并切回各卡 [N/2, D]，通信量同样封顶 N·D</text>

        <line x1="239" y1="344" x2="239" y2="358" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-se)" />
        <line x1="521" y1="344" x2="521" y2="358" stroke="var(--c-comm-stroke)" stroke-width="1.5" marker-end="url(#arr-comm-se)" />

        <!-- Add Shared + Residual -->
        <rect x="148" y="416" width="182" height="28" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.2" />
        <text x="239" y="434" text-anchor="middle" fill="var(--c-text)" font-size="12">+ Shared 输出 + Residual</text>

        <rect x="430" y="416" width="182" height="28" rx="6" fill="var(--c-norm-bg)" stroke="var(--c-norm-bd)" stroke-width="1.2" />
        <text x="521" y="434" text-anchor="middle" fill="var(--c-text)" font-size="12">+ Shared 输出 + Residual</text>

        <line x1="239" y1="400" x2="239" y2="414" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-se)" />
        <line x1="521" y1="400" x2="521" y2="414" stroke="var(--c-arrow)" stroke-width="1.5" marker-end="url(#arr-dark-se)" />

        <!-- Output -->
        <rect x="82" y="484" width="216" height="28" rx="6" fill="var(--c-tok0-bg)" stroke="var(--c-tok0-bd)" stroke-width="1.4" />
        <text x="190" y="502" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Output [N/2, D]（进入下一层）</text>

        <rect x="462" y="484" width="216" height="28" rx="6" fill="var(--c-tok1-bg)" stroke="var(--c-tok1-bd)" stroke-width="1.4" />
        <text x="570" y="502" text-anchor="middle" fill="var(--c-text)" font-size="12" font-weight="600">Output [N/2, D]（进入下一层）</text>
      </svg>
    </div>

    <div class="moe-caption">
      <p v-show="mode === 'tp'" class="cap-p">
        <strong>TP=2 核心特征：</strong>Attention 与每一个 MoE 专家权重都被切分到全部 GPU，每层产生 <strong>2 次全量 AllReduce</strong>（Attention 后一次、MoE 后一次）。通信模式规整且天然负载均衡，但在 PCIe/跨 NUMA 机器上每层都要付出两次全局同步栅栏，且小矩阵切分会带来额外显存元数据开销。
      </p>
      <p v-show="mode === 'ep'" class="cap-p">
        <strong>Standard EP=2 核心特征：</strong>每张卡保存<strong>完整专家</strong>、无权重切分，Shared Expert 整份复制实现本地零通信；MoE 层通过 <strong>All-to-All Dispatch + Combine</strong> 搬运路由后的激活 Token（橙/紫方块在两卡间按专家号重组再回传），单向通信量约为 <code>(N·A·D)/S</code>——当单机卡数 <code>S</code> 小于激活专家数 <code>A</code>（如 Top-6/Top-8）时，通信量会被放大 <code>A/S</code> 倍。
      </p>
      <p v-show="mode === 'smallep'" class="cap-p">
        <strong>SmallEP=2 核心特征：</strong>专门针对单机小卡数（<code>S ≤ A</code>）重构 EP 通信——先 <strong>All-Gather</strong> 广播原始 Token，每卡本地冗余做一次极轻量的 Gate/Sorting，再把本地专家结果提前压成单份 <code>[N, D]</code> 部分和后做 <strong>All-to-All &amp; Reduce</strong>，把单向通信量从 <code>(N·A·D)/S</code> 封顶压缩到 <code>N·D</code>。
      </p>
    </div>
  </div>
</template>

<style scoped>
.moe-diag {
  --c-lane-bg: #eef7ee;
  --c-lane-bd: #b7d9b8;
  --c-bg-card: #ffffff;
  --c-text: #1f2937;
  --c-sub: #4b5563;
  --c-arrow: #4b5563;

  --c-attn-bg: #e0f2fe;
  --c-attn-bd: #38bdf8;
  --c-attn-tx: #0369a1;

  --c-gate-bg: #ffe4e6;
  --c-gate-bd: #fb7185;
  --c-gate-tx: #be123c;

  --c-shared-bg: #dcfce7;
  --c-shared-bd: #34d399;
  --c-shared-tx: #047857;

  --c-exp-bg: #ffffff;
  --c-exp-bd: #6366f1;
  --c-exp-tx: #3730a3;

  --c-comm-bg: rgba(191, 219, 254, 0.72);
  --c-comm-stroke: #2563eb;
  --c-comm-tx: #1d4ed8;

  --c-norm-bg: #f3f4f6;
  --c-norm-bd: #cbd5e1;

  --c-tok0-bg: #fde6c4;
  --c-tok0-bd: #f59e0b;
  --c-tok1-bg: #e9d5ff;
  --c-tok1-bd: #a855f7;

  margin: 1.25rem 0;
  padding: 0.9rem 1rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
}

:global(.dark) .moe-diag {
  --c-lane-bg: rgba(34, 84, 61, 0.24);
  --c-lane-bd: rgba(74, 222, 128, 0.3);
  --c-bg-card: #1e2430;
  --c-text: #f1f5f9;
  --c-sub: #cbd5e1;
  --c-arrow: #94a3b8;

  --c-attn-bg: rgba(14, 116, 144, 0.35);
  --c-attn-bd: #38bdf8;
  --c-attn-tx: #7dd3fc;

  --c-gate-bg: rgba(159, 18, 57, 0.35);
  --c-gate-bd: #fb7185;
  --c-gate-tx: #fda4af;

  --c-shared-bg: rgba(6, 95, 70, 0.4);
  --c-shared-bd: #34d399;
  --c-shared-tx: #6ee7b7;

  --c-exp-bg: rgba(49, 46, 129, 0.42);
  --c-exp-bd: #818cf8;
  --c-exp-tx: #c7d2fe;

  --c-comm-bg: rgba(30, 58, 138, 0.55);
  --c-comm-stroke: #60a5fa;
  --c-comm-tx: #93c5fd;

  --c-norm-bg: rgba(51, 65, 85, 0.55);
  --c-norm-bd: #64748b;

  --c-tok0-bg: rgba(180, 83, 9, 0.45);
  --c-tok0-bd: #fbbf24;
  --c-tok1-bg: rgba(107, 33, 168, 0.45);
  --c-tok1-bd: #c084fc;
}

.moe-diag-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-bottom: 0.65rem;
  border-bottom: 1px solid var(--vp-c-divider);
}
.moe-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.moe-tab {
  padding: 0.3rem 0.65rem;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}
.moe-tab.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-white);
}
.moe-badge {
  font-size: 12px;
  font-family: var(--vp-font-family-mono);
  color: var(--vp-c-text-2);
}

.moe-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.55rem 0 0.7rem;
  font-size: 12px;
  color: var(--vp-c-text-2);
}
.lg-item {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.lg-dot {
  width: 11px;
  height: 11px;
  border-radius: 3px;
  display: inline-block;
  border: 1px solid transparent;
}
.c-attn { background: var(--c-attn-bg); border-color: var(--c-attn-bd); }
.c-gate { background: var(--c-gate-bg); border-color: var(--c-gate-bd); }
.c-shared { background: var(--c-shared-bg); border-color: var(--c-shared-bd); }
.c-exp { background: var(--c-exp-bg); border-color: var(--c-exp-bd); }
.c-comm { background: var(--c-comm-bg); border-color: var(--c-comm-stroke); }
.c-tok0 { background: var(--c-tok0-bg); border-color: var(--c-tok0-bd); }
.c-tok1 { background: var(--c-tok1-bg); border-color: var(--c-tok1-bd); }

.moe-svg-wrap {
  width: 100%;
  overflow-x: auto;
}
.moe-svg {
  width: 100%;
  min-width: 600px;
  height: auto;
  display: block;
}
.moe-caption {
  margin-top: 0.7rem;
  padding-top: 0.65rem;
  border-top: 1px solid var(--vp-c-divider);
  font-size: 13px;
  line-height: 1.65;
  color: var(--vp-c-text-2);
}
.moe-caption strong {
  color: var(--vp-c-text-1);
}
.cap-p {
  margin: 0;
}
</style>
