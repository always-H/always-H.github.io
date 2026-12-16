<script setup lang="ts">
import { ref } from 'vue'

type Mode = 'tp' | 'ep' | 'smallep'
const mode = ref<Mode>('tp')

const tabs: { id: Mode; label: string; badge: string }[] = [
  { id: 'tp', label: '1. TP=2（张量并行）', badge: '每层 2× AllReduce · 通信量 ∝ N·D' },
  { id: 'ep', label: '2. Standard EP=2（标准专家并行）', badge: 'MoE 2× All-to-All · 通信量 ∝ N·A·D / S' },
  { id: 'smallep', label: '3. SmallEP=2（OSDI\'26 小卡优化）', badge: 'All-Gather + Reduce-Scatter · 通信量 ∝ N·D' }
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

    <div class="moe-svg-wrap">
      <!-- MODE 1: TP=2 -->
      <svg v-if="mode === 'tp'" viewBox="0 0 760 470" class="moe-svg" role="img" aria-label="TP=2 单层完整前向与通信示意图">
        <defs>
          <marker id="m-tp-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-text-2)" />
          </marker>
          <marker id="m-tp-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-danger-1)" />
          </marker>
        </defs>

        <!-- GPU 0 & GPU 1 columns -->
        <rect x="16" y="10" width="346" height="450" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" />
        <text x="189" y="30" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 0（持有全部专家的前 1/2 分片）</text>

        <rect x="398" y="10" width="346" height="450" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" />
        <text x="571" y="30" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 1（持有全部专家的后 1/2 分片）</text>

        <!-- Input -->
        <rect x="114" y="42" width="150" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="189" y="60" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Input [N, D] + RMSNorm</text>
        <rect x="496" y="42" width="150" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="571" y="60" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Input [N, D] + RMSNorm</text>

        <line x1="189" y1="70" x2="189" y2="86" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-tp-b)" />
        <line x1="571" y1="70" x2="571" y2="86" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-tp-b)" />

        <!-- Attention -->
        <rect x="46" y="88" width="286" height="42" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.4" />
        <text x="189" y="106" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">Attention（前 1/2 Heads · KV Cache 均分）</text>
        <text x="189" y="122" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">QKV 列切 → FlashAttn → O_proj 行切（输出部分和）</text>

        <rect x="428" y="88" width="286" height="42" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.4" />
        <text x="571" y="106" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">Attention（后 1/2 Heads · KV Cache 均分）</text>
        <text x="571" y="122" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">QKV 列切 → FlashAttn → O_proj 行切（输出部分和）</text>

        <!-- Comm 1: AllReduce -->
        <rect x="46" y="144" width="668" height="30" rx="7" fill="var(--vp-c-danger-soft)" stroke="var(--vp-c-danger-1)" stroke-width="1.5" />
        <text x="380" y="163" text-anchor="middle" fill="var(--vp-c-danger-1)" font-size="12.5" font-weight="700">通信 ①：AllReduce（同步汇总全卡 Attention 输出，形状 [N, D]）</text>

        <line x1="189" y1="130" x2="189" y2="142" stroke="var(--vp-c-danger-1)" stroke-width="1.6" marker-end="url(#m-tp-r)" />
        <line x1="571" y1="130" x2="571" y2="142" stroke="var(--vp-c-danger-1)" stroke-width="1.6" marker-end="url(#m-tp-r)" />
        <line x1="189" y1="174" x2="189" y2="190" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-tp-b)" />
        <line x1="571" y1="174" x2="571" y2="190" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-tp-b)" />

        <!-- Residual + RMSNorm -->
        <rect x="84" y="192" width="210" height="26" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="189" y="209" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Residual Add + Post-Attn RMSNorm</text>
        <rect x="466" y="192" width="210" height="26" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="571" y="209" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Residual Add + Post-Attn RMSNorm</text>

        <!-- Branches into Shared Expert + Gate + Routed Experts -->
        <line x1="120" y1="218" x2="90" y2="238" stroke="var(--vp-c-text-2)" stroke-width="1.4" marker-end="url(#m-tp-b)" />
        <line x1="220" y1="218" x2="245" y2="238" stroke="var(--vp-c-text-2)" stroke-width="1.4" marker-end="url(#m-tp-b)" />
        <line x1="502" y1="218" x2="472" y2="238" stroke="var(--vp-c-text-2)" stroke-width="1.4" marker-end="url(#m-tp-b)" />
        <line x1="602" y1="218" x2="627" y2="238" stroke="var(--vp-c-text-2)" stroke-width="1.4" marker-end="url(#m-tp-b)" />

        <!-- Shared Expert (TP sliced) -->
        <rect x="30" y="240" width="114" height="106" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
        <text x="87" y="266" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Shared Expert</text>
        <text x="87" y="286" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">(前 1/2 分片)</text>
        <text x="87" y="306" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">Gate/Up 列切</text>
        <text x="87" y="324" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">Down 行切</text>

        <rect x="412" y="240" width="114" height="106" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
        <text x="469" y="266" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Shared Expert</text>
        <text x="469" y="286" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">(后 1/2 分片)</text>
        <text x="469" y="306" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">Gate/Up 列切</text>
        <text x="469" y="324" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">Down 行切</text>

        <!-- Gate + Routed Experts (TP sliced) -->
        <rect x="156" y="240" width="192" height="28" rx="6" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.3" />
        <text x="252" y="258" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12" font-weight="600">Gate / Router（全副本算 Top-k）</text>
        <line x1="252" y1="268" x2="252" y2="282" stroke="var(--vp-c-text-2)" stroke-width="1.4" marker-end="url(#m-tp-b)" />

        <rect x="156" y="284" width="192" height="62" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.4" />
        <text x="252" y="304" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">Routed: E1, E2, E3, E4 (各1/2)</text>
        <text x="252" y="321" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">每专家 Gate/Up 列切 → SiLU → Down 行切</text>
        <text x="252" y="336" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">本地 Weighted Sum（得部分和）</text>

        <rect x="538" y="240" width="192" height="28" rx="6" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.3" />
        <text x="634" y="258" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12" font-weight="600">Gate / Router（全副本算 Top-k）</text>
        <line x1="634" y1="268" x2="634" y2="282" stroke="var(--vp-c-text-2)" stroke-width="1.4" marker-end="url(#m-tp-b)" />

        <rect x="538" y="284" width="192" height="62" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.4" />
        <text x="634" y="304" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">Routed: E1, E2, E3, E4 (各1/2)</text>
        <text x="634" y="321" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">每专家 Gate/Up 列切 → SiLU → Down 行切</text>
        <text x="634" y="336" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">本地 Weighted Sum（得部分和）</text>

        <!-- Merge into Comm 2 -->
        <line x1="87" y1="346" x2="170" y2="366" stroke="var(--vp-c-danger-1)" stroke-width="1.5" marker-end="url(#m-tp-r)" />
        <line x1="252" y1="346" x2="210" y2="366" stroke="var(--vp-c-danger-1)" stroke-width="1.5" marker-end="url(#m-tp-r)" />
        <line x1="469" y1="346" x2="552" y2="366" stroke="var(--vp-c-danger-1)" stroke-width="1.5" marker-end="url(#m-tp-r)" />
        <line x1="634" y1="346" x2="592" y2="366" stroke="var(--vp-c-danger-1)" stroke-width="1.5" marker-end="url(#m-tp-r)" />

        <!-- Comm 2: AllReduce -->
        <rect x="46" y="368" width="668" height="32" rx="7" fill="var(--vp-c-danger-soft)" stroke="var(--vp-c-danger-1)" stroke-width="1.5" />
        <text x="380" y="388" text-anchor="middle" fill="var(--vp-c-danger-1)" font-size="12.5" font-weight="700">通信 ②：AllReduce（合并 Shared + Routed 局部输出，形状 [N, D]）</text>

        <line x1="189" y1="400" x2="189" y2="416" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-tp-b)" />
        <line x1="571" y1="400" x2="571" y2="416" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-tp-b)" />

        <rect x="94" y="418" width="190" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="189" y="436" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Residual Add → Output [N, D]</text>
        <rect x="476" y="418" width="190" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="571" y="436" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Residual Add → Output [N, D]</text>
      </svg>

      <!-- MODE 2: Standard EP=2 -->
      <svg v-else-if="mode === 'ep'" viewBox="0 0 760 490" class="moe-svg" role="img" aria-label="Standard EP=2 单层完整前向与通信示意图">
        <defs>
          <marker id="m-ep-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-text-2)" />
          </marker>
          <marker id="m-ep-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-warning-1)" />
          </marker>
        </defs>

        <rect x="16" y="10" width="346" height="470" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" />
        <text x="189" y="30" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 0（托管完整专家 E1, E2）</text>

        <rect x="398" y="10" width="346" height="470" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" />
        <text x="571" y="30" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 1（托管完整专家 E3, E4）</text>

        <!-- Input [N/2, D] -->
        <rect x="94" y="40" width="190" height="26" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="189" y="57" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Input [N/2, D] + RMSNorm</text>
        <rect x="476" y="40" width="190" height="26" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="571" y="57" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Input [N/2, D] + RMSNorm</text>

        <!-- Attention (DP / CP / TP) -->
        <rect x="46" y="78" width="286" height="42" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.4" />
        <text x="189" y="96" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">Attention（DP-Attn 零通信 / CP Pass-KV）</text>
        <text x="189" y="112" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">独立处理本卡 N/2 tokens（注：若用 TP-Attn 则有 AllReduce）</text>

        <rect x="428" y="78" width="286" height="42" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.4" />
        <text x="571" y="96" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">Attention（DP-Attn 零通信 / CP Pass-KV）</text>
        <text x="571" y="112" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">独立处理本卡 N/2 tokens（OSDI'26 Prefill 用 CP Pass-KV）</text>

        <line x1="332" y1="99" x2="428" y2="99" stroke="var(--vp-c-brand-1)" stroke-width="1.4" stroke-dasharray="4 3" />
        <text x="380" y="93" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="10.5">CP: Pass-KV</text>

        <!-- Residual + Norm -->
        <rect x="84" y="132" width="210" height="24" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="189" y="148" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="11.5">Residual Add + Post-Attn RMSNorm</text>
        <rect x="466" y="132" width="210" height="24" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="571" y="148" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="11.5">Residual Add + Post-Attn RMSNorm</text>

        <!-- Shared Expert side branch (full replica, zero comm) -->
        <rect x="26" y="170" width="96" height="244" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
        <text x="74" y="274" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Shared</text>
        <text x="74" y="292" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Expert</text>
        <text x="74" y="312" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">完整副本</text>
        <text x="74" y="328" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">本地零通信</text>

        <rect x="638" y="170" width="96" height="244" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
        <text x="686" y="274" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Shared</text>
        <text x="686" y="292" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Expert</text>
        <text x="686" y="312" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">完整副本</text>
        <text x="686" y="328" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">本地零通信</text>

        <!-- Gate + Sorting -->
        <rect x="134" y="170" width="212" height="28" rx="6" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.3" />
        <text x="240" y="188" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12" font-weight="600">Gate + Sorting (本地 N/2 tokens)</text>

        <rect x="414" y="170" width="212" height="28" rx="6" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.3" />
        <text x="520" y="188" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12" font-weight="600">Gate + Sorting (本地 N/2 tokens)</text>

        <!-- Comm 1: All-to-All Dispatch -->
        <rect x="134" y="212" width="492" height="36" rx="7" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.5" />
        <text x="380" y="229" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12.5" font-weight="700">MoE 通信 ①：All-to-All Dispatch（按目标专家分发 Token）</text>
        <text x="380" y="244" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">每链路通信量 ≈ (N · A · D) / S（路由到 E1~E2 去 GPU0，E3~E4 去 GPU1）</text>

        <line x1="240" y1="198" x2="240" y2="210" stroke="var(--vp-c-warning-1)" stroke-width="1.5" marker-end="url(#m-ep-w)" />
        <line x1="520" y1="198" x2="520" y2="210" stroke="var(--vp-c-warning-1)" stroke-width="1.5" marker-end="url(#m-ep-w)" />
        <line x1="240" y1="248" x2="240" y2="264" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-ep-b)" />
        <line x1="520" y1="248" x2="520" y2="264" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-ep-b)" />

        <!-- Local Whole Experts -->
        <rect x="134" y="266" width="212" height="44" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.5" />
        <text x="240" y="285" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="700">完整专家计算：E1 ~ E2</text>
        <text x="240" y="302" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">零切分 Grouped GEMM（无 AllReduce）</text>

        <rect x="414" y="266" width="212" height="44" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.5" />
        <text x="520" y="285" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="700">完整专家计算：E3 ~ E4</text>
        <text x="520" y="302" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">零切分 Grouped GEMM（无 AllReduce）</text>

        <!-- Comm 2: All-to-All Combine -->
        <rect x="134" y="324" width="492" height="36" rx="7" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.5" />
        <text x="380" y="341" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12.5" font-weight="700">MoE 通信 ②：All-to-All Combine（将专家结果送回原 Token 所在卡）</text>
        <text x="380" y="356" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">每链路通信量再次 ≈ (N · A · D) / S（每个 Token 仍展开为 A 份结果回传）</text>

        <line x1="240" y1="310" x2="240" y2="322" stroke="var(--vp-c-warning-1)" stroke-width="1.5" marker-end="url(#m-ep-w)" />
        <line x1="520" y1="310" x2="520" y2="322" stroke="var(--vp-c-warning-1)" stroke-width="1.5" marker-end="url(#m-ep-w)" />
        <line x1="240" y1="360" x2="240" y2="376" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-ep-b)" />
        <line x1="520" y1="360" x2="520" y2="376" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-ep-b)" />

        <!-- Weighted Sum + Add Shared -->
        <rect x="134" y="378" width="212" height="36" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="240" y="395" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">Weighted Sum + Shared 输出</text>
        <text x="240" y="409" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">乘以 Gate 权重并加权求和</text>

        <rect x="414" y="378" width="212" height="36" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="520" y="395" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">Weighted Sum + Shared 输出</text>
        <text x="520" y="409" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">乘以 Gate 权重并加权求和</text>

        <rect x="84" y="432" width="210" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="189" y="450" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Residual Add → Output [N/2, D]</text>
        <rect x="466" y="432" width="210" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="571" y="450" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Residual Add → Output [N/2, D]</text>
      </svg>

      <!-- MODE 3: SmallEP=2 -->
      <svg v-else viewBox="0 0 760 490" class="moe-svg" role="img" aria-label="SmallEP=2 单层完整前向与通信示意图">
        <defs>
          <marker id="m-se-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-text-2)" />
          </marker>
          <marker id="m-se-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-tip-1)" />
          </marker>
        </defs>

        <rect x="16" y="10" width="346" height="470" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" />
        <text x="189" y="30" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 0（托管 E1, E2 · 适合 S ≤ A）</text>

        <rect x="398" y="10" width="346" height="470" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" />
        <text x="571" y="30" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 1（托管 E3, E4 · 适合 S ≤ A）</text>

        <!-- Attention + Norm -->
        <rect x="46" y="42" width="286" height="48" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.3" />
        <text x="189" y="61" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">RMSNorm → Attention (CP/DP) → Residual</text>
        <text x="189" y="79" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">产出本地 [N/2, D]（同时并行算本地 Shared Expert）</text>

        <rect x="428" y="42" width="286" height="48" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.3" />
        <text x="571" y="61" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">RMSNorm → Attention (CP/DP) → Residual</text>
        <text x="571" y="79" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">产出本地 [N/2, D]（同时并行算本地 Shared Expert）</text>

        <!-- Comm 1: All-Gather -->
        <rect x="134" y="108" width="492" height="36" rx="7" fill="var(--vp-c-tip-soft)" stroke="var(--vp-c-tip-1)" stroke-width="1.5" />
        <text x="380" y="125" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12.5" font-weight="700">SmallEP 通信 ①：All-Gather（汇总未排序全量 Token → [N, D]）</text>
        <text x="380" y="140" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">通信量固定为 N·D（不再乘以激活专家数 A，小 EP 下大幅减半！）</text>

        <!-- Shared Expert side branch -->
        <rect x="26" y="108" width="96" height="306" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
        <text x="74" y="252" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Shared</text>
        <text x="74" y="270" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Expert</text>
        <text x="74" y="290" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">只算本地</text>
        <text x="74" y="306" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">N/2 tokens</text>

        <rect x="638" y="108" width="96" height="306" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
        <text x="686" y="252" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Shared</text>
        <text x="686" y="270" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12" font-weight="600">Expert</text>
        <text x="686" y="290" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">只算本地</text>
        <text x="686" y="306" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">N/2 tokens</text>

        <line x1="240" y1="90" x2="240" y2="106" stroke="var(--vp-c-tip-1)" stroke-width="1.5" marker-end="url(#m-se-g)" />
        <line x1="520" y1="90" x2="520" y2="106" stroke="var(--vp-c-tip-1)" stroke-width="1.5" marker-end="url(#m-se-g)" />

        <!-- Replicated Gate + Sorting + Filter -->
        <rect x="134" y="162" width="212" height="44" rx="6" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.3" />
        <text x="240" y="180" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12" font-weight="600">全量 Gate + Sorting ([N, D])</text>
        <text x="240" y="197" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">仅保留路由到 E1~E2 的 Token，丢弃其余</text>

        <rect x="414" y="162" width="212" height="44" rx="6" fill="var(--vp-c-warning-soft)" stroke="var(--vp-c-warning-1)" stroke-width="1.3" />
        <text x="520" y="180" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="12" font-weight="600">全量 Gate + Sorting ([N, D])</text>
        <text x="520" y="197" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">仅保留路由到 E3~E4 的 Token，丢弃其余</text>

        <line x1="240" y1="144" x2="240" y2="160" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-se-b)" />
        <line x1="520" y1="144" x2="520" y2="160" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-se-b)" />

        <!-- Expert Compute + Local Partial Weighted Sum -->
        <rect x="134" y="224" width="212" height="42" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.5" />
        <text x="240" y="243" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="700">本地计算完整专家 E1 ~ E2</text>
        <text x="240" y="259" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">算完立刻做本地部分加权求和</text>

        <rect x="414" y="224" width="212" height="42" rx="7" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.5" />
        <text x="520" y="243" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="700">本地计算完整专家 E3 ~ E4</text>
        <text x="520" y="259" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">算完立刻做本地部分加权求和</text>

        <line x1="240" y1="206" x2="240" y2="222" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-se-b)" />
        <line x1="520" y1="206" x2="520" y2="222" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-se-b)" />

        <!-- Partial Sum [N, D] -->
        <rect x="134" y="284" width="212" height="36" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="240" y="301" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">Local Partial Sum [N, D]</text>
        <text x="240" y="315" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">把 A 份专家输出先压缩成 1 份 [N, D]</text>

        <rect x="414" y="284" width="212" height="36" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="520" y="301" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">Local Partial Sum [N, D]</text>
        <text x="520" y="315" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">把 A 份专家输出先压缩成 1 份 [N, D]</text>

        <line x1="240" y1="266" x2="240" y2="282" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-se-b)" />
        <line x1="520" y1="266" x2="520" y2="282" stroke="var(--vp-c-text-2)" stroke-width="1.5" marker-end="url(#m-se-b)" />

        <!-- Comm 2: All-to-All & Reduce (Reduce-Scatter) -->
        <rect x="134" y="338" width="492" height="38" rx="7" fill="var(--vp-c-tip-soft)" stroke="var(--vp-c-tip-1)" stroke-width="1.5" />
        <text x="380" y="355" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="12.5" font-weight="700">SmallEP 通信 ②：All-to-All &amp; Reduce（归约并切回各卡 [N/2, D]）</text>
        <text x="380" y="370" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11">通信量同样封顶在 N·D（无需按 A 份未归约输出回传）</text>

        <line x1="240" y1="320" x2="240" y2="336" stroke="var(--vp-c-tip-1)" stroke-width="1.5" marker-end="url(#m-se-g)" />
        <line x1="520" y1="320" x2="520" y2="336" stroke="var(--vp-c-tip-1)" stroke-width="1.5" marker-end="url(#m-se-g)" />

        <!-- Final Output -->
        <rect x="134" y="394" width="212" height="26" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="240" y="411" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">加上 Shared Expert + Residual</text>
        <rect x="414" y="394" width="212" height="26" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="520" y="411" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">加上 Shared Expert + Residual</text>

        <rect x="84" y="434" width="210" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="189" y="452" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Output [N/2, D]（进入下一层）</text>
        <rect x="466" y="434" width="210" height="28" rx="6" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.2" />
        <text x="571" y="452" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12">Output [N/2, D]（进入下一层）</text>
      </svg>
    </div>

    <div class="moe-caption">
      <template v-if="mode === 'tp'">
        <strong>TP=2 核心特征：</strong>Attention 与每一个 MoE 专家权重都被切分到全部 GPU，每层产生 <strong>2 次全量 AllReduce</strong>（Attention 后一次、MoE 后一次）。通信模式规整且天然负载均衡，但在 PCIe/跨 NUMA 机器上每层都要付出两次全局同步栅栏，且小矩阵切分会带来额外显存元数据开销。
      </template>
      <template v-else-if="mode === 'ep'">
        <strong>Standard EP=2 核心特征（对应 OSDI'26 Fig. 6a）：</strong>每张卡保存<strong>完整专家</strong>、无权重切分，Shared Expert 可整份复制实现本地零通信；MoE 层通过 <strong>All-to-All Dispatch + Combine</strong> 搬运激活 Token，单向通信量为 <code>(N·A·D)/S</code>——当单机卡数 <code>S</code> 远小于激活专家数 <code>A</code>（如 Top-6/Top-8）时，通信量会被放大 <code>A/S</code> 倍。
      </template>
      <template v-else>
        <strong>SmallEP=2 核心特征（对应 OSDI'26 Fig. 6b）：</strong>专门针对单机小卡数（<code>S ≤ A</code>）重构 EP 通信——先 <strong>All-Gather</strong> 广播原始 Token，每卡本地冗余做一次极轻量的 Gate/Sorting，再把本地专家结果先压成 <code>[N, D]</code> 部分和后做 <strong>All-to-All &amp; Reduce</strong>，把通信量从 <code>(N·A·D)/S</code> 封顶压缩到 <code>N·D</code>（实测省约 50% 通信量）。
      </template>
    </div>
  </div>
</template>

<style scoped>
.moe-diag {
  margin: 1.25rem 0;
  padding: 0.9rem 1rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
}
.moe-diag-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-bottom: 0.65rem;
  margin-bottom: 0.75rem;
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
</style>
