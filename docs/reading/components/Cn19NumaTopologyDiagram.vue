<script setup lang="ts">
import { ref } from 'vue'

type TopoMode = 'tp4' | 'ep2' | 'ep4'
const mode = ref<TopoMode>('tp4')

const tabs: { id: TopoMode; label: string; metric: string }[] = [
  { id: 'tp4', label: '1. TP=4 / AdaOffload (HTP)', metric: '实测: G=96 · BS8 63.6 · 6k 187 tok/s' },
  { id: 'ep2', label: '2. EP=2 分层 (moe_tp=2×ep=2)', metric: '实测(G=96): BS8 67.6(同G最高) · 6k 204 tok/s' },
  { id: 'ep4', label: '3. EP=4 + 空闲卡窃取 (G=128)', metric: '实测: G=128(-1.2G) · BS8 76.4 · 6k 285 tok/s' }
]
</script>

<template>
  <div class="numa-diag">
    <div class="numa-bar">
      <div class="numa-tabs" role="tablist">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          class="numa-tab"
          :class="{ active: mode === t.id }"
          @click="mode = t.id"
        >
          {{ t.label }}
        </button>
      </div>
      <span class="numa-pill">{{ tabs.find(t => t.id === mode)?.metric }}</span>
    </div>

    <div class="numa-svg-wrap">
      <svg viewBox="0 0 760 328" class="numa-svg" role="img" aria-label="cn19双路NUMA与四路PCIe下TP与EP工作流对比图">
        <defs>
          <marker id="na-p" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-brand-1)" />
          </marker>
          <marker id="na-e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-danger-1)" />
          </marker>
          <marker id="na-s" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-tip-1)" />
          </marker>
          <marker id="na-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1.5 L9 5 L0 8.5 z" fill="var(--vp-c-warning-1)" />
          </marker>
        </defs>

        <!-- NUMA frames -->
        <rect x="10" y="6" width="332" height="316" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" stroke-dasharray="5 3" />
        <text x="24" y="25" fill="var(--vp-c-text-2)" font-size="12" font-weight="600">NUMA 0（Socket 0 · 24核 + 8通道 DDR4）</text>

        <rect x="418" y="6" width="332" height="316" rx="10" fill="var(--vp-c-bg-soft)" stroke="var(--vp-c-divider)" stroke-width="1.3" stroke-dasharray="5 3" />
        <text x="432" y="25" fill="var(--vp-c-text-2)" font-size="12" font-weight="600">NUMA 1（Socket 1 · 24核 + 8通道 DDR4）</text>

        <!-- DDR4 -->
        <rect x="26" y="36" width="300" height="44" rx="7" fill="var(--vp-c-bg)" :stroke="mode === 'ep4' ? 'var(--vp-c-brand-1)' : 'var(--vp-c-divider)'" stroke-width="1.5" />
        <text x="176" y="55" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'NUMA 0 内存（AdaOffload HTP 也对齐 NUMA）' : mode === 'ep2' ? 'NUMA 0 内存（左半专家冷副本）' : 'NUMA 0 内存（本地冷专家池）' }}
        </text>
        <text x="176" y="72" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">
          {{ mode === 'tp4' ? '存冷专家左半片（供 CPU0 算 / GPU0,1 拉）' : mode === 'ep2' ? '与 GPU0/1 (moe_tp=2) 域对齐' : '优先供 CPU 0 算极冷专家（不与 H2D 撞车）' }}
        </text>

        <rect x="434" y="36" width="300" height="44" rx="7" fill="var(--vp-c-bg)" :stroke="mode === 'ep4' ? 'var(--vp-c-tip-1)' : 'var(--vp-c-divider)'" stroke-width="1.5" />
        <text x="584" y="55" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'NUMA 1 内存（本地对齐）' : mode === 'ep2' ? 'NUMA 1 内存（右半专家冷副本）' : 'NUMA 1 内存（独立供流式 H2D）' }}
        </text>
        <text x="584" y="72" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">
          {{ mode === 'tp4' ? '存冷专家右半片（供 CPU1 算 / GPU2,3 拉）' : mode === 'ep2' ? '与 GPU2/3 (moe_tp=2) 域对齐' : '专供空闲 GPU2/3 双路并行流式拉取' }}
        </text>

        <!-- Stems -->
        <line x1="176" y1="80" x2="176" y2="108" stroke="var(--vp-c-divider)" stroke-width="2.5" />
        <line x1="584" y1="80" x2="584" y2="108" stroke="var(--vp-c-divider)" stroke-width="2.5" />

        <!-- CPU + Root Complex -->
        <rect x="26" y="108" width="300" height="54" rx="8" fill="var(--vp-c-bg)" :stroke="mode === 'ep4' ? 'var(--vp-c-brand-1)' : 'var(--vp-c-divider)'" stroke-width="1.5" />
        <text x="176" y="128" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'CPU 0（与 GPU TP 解耦 · 本地算）' : mode === 'ep2' ? 'CPU 0（NUMA 0 本地冷专家计算）' : 'CPU 0（专注少量轻冷专家）' }}
        </text>
        <text x="176" y="149" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">PCIe 4.0 Root Complex (GPU0/1 共享)</text>

        <rect x="434" y="108" width="300" height="54" rx="8" fill="var(--vp-c-bg)" stroke="var(--vp-c-divider)" stroke-width="1.5" />
        <text x="584" y="128" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'CPU 1（与 GPU TP 解耦 · 本地算）' : mode === 'ep2' ? 'CPU 1（NUMA 1 本地冷专家计算）' : 'CPU 1（让出 DDR4 带宽给 GPU2/3）' }}
        </text>
        <text x="584" y="149" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">PCIe 4.0 Root Complex (GPU2/3 共享)</text>

        <!-- UPI bridge -->
        <line x1="326" y1="135" x2="434" y2="135" stroke="var(--vp-c-divider)" stroke-width="3" />
        <text x="380" y="122" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="12" font-weight="600">SYS (UPI)</text>

        <!-- 4 PCIe links -->
        <line x1="96" y1="162" x2="96" y2="232" stroke="var(--vp-c-divider)" stroke-width="2.4" />
        <line x1="256" y1="162" x2="256" y2="232" stroke="var(--vp-c-divider)" stroke-width="2.4" />
        <line x1="504" y1="162" x2="504" y2="232" stroke="var(--vp-c-divider)" stroke-width="2.4" />
        <line x1="664" y1="162" x2="664" y2="232" stroke="var(--vp-c-divider)" stroke-width="2.4" />

        <!-- NODE arcs -->
        <path d="M 118 232 Q 176 182 234 232" fill="none" stroke="var(--vp-c-divider)" stroke-width="1.4" stroke-dasharray="4 3" />
        <path d="M 526 232 Q 584 182 642 232" fill="none" stroke="var(--vp-c-divider)" stroke-width="1.4" stroke-dasharray="4 3" />

        <!-- 4 GPUs -->
        <rect x="26" y="232" width="142" height="76" rx="8" fill="var(--vp-c-bg)" :stroke="mode === 'tp4' ? 'var(--vp-c-warning-1)' : 'var(--vp-c-brand-1)'" stroke-width="1.6" />
        <text x="97" y="252" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 0</text>
        <text x="97" y="272" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'E0~E95 各存 1/4' : mode === 'ep2' ? 'E0~E47 各存 1/2' : '完整 E0~E31 (忙碌)' }}
        </text>
        <text x="97" y="293" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">
          {{ mode === 'tp4' ? '锁步拉冷专家 1/4' : mode === 'ep2' ? '岛内 TP=2 (走NODE)' : '零切分 · 省显存' }}
        </text>

        <rect x="184" y="232" width="142" height="76" rx="8" fill="var(--vp-c-bg)" :stroke="mode === 'tp4' ? 'var(--vp-c-warning-1)' : 'var(--vp-c-brand-1)'" stroke-width="1.6" />
        <text x="255" y="252" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 1</text>
        <text x="255" y="272" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'E0~E95 各存 1/4' : mode === 'ep2' ? 'E0~E47 各存 1/2' : '完整 E32~E63 (忙碌)' }}
        </text>
        <text x="255" y="293" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">
          {{ mode === 'tp4' ? '锁步拉冷专家 1/4' : mode === 'ep2' ? '岛内 TP=2 (走NODE)' : '零切分 · 省显存' }}
        </text>

        <rect x="434" y="232" width="142" height="76" rx="8" fill="var(--vp-c-bg)" :stroke="mode === 'tp4' ? 'var(--vp-c-warning-1)' : 'var(--vp-c-tip-1)'" stroke-width="1.6" />
        <text x="505" y="252" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 2</text>
        <text x="505" y="272" text-anchor="middle" :fill="mode === 'tp4' ? 'var(--vp-c-brand-1)' : 'var(--vp-c-tip-1)'" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'E0~E95 各存 1/4' : mode === 'ep2' ? 'E48~E95 各存 1/2' : '完整 E64~E95 (闲)' }}
        </text>
        <text x="505" y="293" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">
          {{ mode === 'tp4' ? '锁步拉冷专家 1/4' : mode === 'ep2' ? '岛内 TP=2 (走NODE)' : '窃取冷专家 E_coldA' }}
        </text>

        <rect x="592" y="232" width="142" height="76" rx="8" fill="var(--vp-c-bg)" :stroke="mode === 'tp4' ? 'var(--vp-c-warning-1)' : 'var(--vp-c-tip-1)'" stroke-width="1.6" />
        <text x="663" y="252" text-anchor="middle" fill="var(--vp-c-text-1)" font-size="13" font-weight="700">GPU 3</text>
        <text x="663" y="272" text-anchor="middle" :fill="mode === 'tp4' ? 'var(--vp-c-brand-1)' : 'var(--vp-c-tip-1)'" font-size="12" font-weight="600">
          {{ mode === 'tp4' ? 'E0~E95 各存 1/4' : mode === 'ep2' ? 'E48~E95 各存 1/2' : '完整 E96~E127 (闲)' }}
        </text>
        <text x="663" y="293" text-anchor="middle" fill="var(--vp-c-text-2)" font-size="11.5">
          {{ mode === 'tp4' ? '锁步拉冷专家 1/4' : mode === 'ep2' ? '岛内 TP=2 (走NODE)' : '窃取冷专家 E_coldB' }}
        </text>

        <!-- Dynamic Flows: TP=4 -->
        <g v-show="mode === 'tp4'">
          <path d="M 176 80 L 176 108" fill="none" stroke="var(--vp-c-warning-1)" stroke-width="3" class="flow-fwd" marker-end="url(#na-w)" />
          <path d="M 584 80 L 584 108" fill="none" stroke="var(--vp-c-warning-1)" stroke-width="3" class="flow-fwd" marker-end="url(#na-w)" />
          <path d="M 96 162 L 96 228" fill="none" stroke="var(--vp-c-warning-1)" stroke-width="2.8" class="flow-fwd" marker-end="url(#na-w)" />
          <path d="M 256 162 L 256 228" fill="none" stroke="var(--vp-c-warning-1)" stroke-width="2.8" class="flow-fwd" marker-end="url(#na-w)" />
          <path d="M 504 162 L 504 228" fill="none" stroke="var(--vp-c-warning-1)" stroke-width="2.8" class="flow-fwd" marker-end="url(#na-w)" />
          <path d="M 664 162 L 664 228" fill="none" stroke="var(--vp-c-warning-1)" stroke-width="2.8" class="flow-fwd" marker-end="url(#na-w)" />
          <path d="M 118 232 Q 176 182 234 232" fill="none" stroke="var(--vp-c-danger-1)" stroke-width="2.4" class="flow-bi" marker-start="url(#na-e)" marker-end="url(#na-e)" />
          <path d="M 526 232 Q 584 182 642 232" fill="none" stroke="var(--vp-c-danger-1)" stroke-width="2.4" class="flow-bi" marker-start="url(#na-e)" marker-end="url(#na-e)" />
          <path d="M 326 135 L 434 135" fill="none" stroke="var(--vp-c-danger-1)" stroke-width="4.5" class="flow-bi" marker-start="url(#na-e)" marker-end="url(#na-e)" />

          <rect x="310" y="167" width="140" height="22" rx="5" fill="var(--vp-c-bg)" stroke="var(--vp-c-danger-1)" stroke-width="1.3" />
          <text x="380" y="182" text-anchor="middle" fill="var(--vp-c-danger-1)" font-size="11.5" font-weight="600">AllReduce 必过 SYS!</text>
        </g>

        <!-- Dynamic Flows: EP=2 -->
        <g v-show="mode === 'ep2'">
          <path d="M 118 232 Q 176 182 234 232" fill="none" stroke="var(--vp-c-brand-1)" stroke-width="3" class="flow-bi" marker-start="url(#na-p)" marker-end="url(#na-p)" />
          <path d="M 526 232 Q 584 182 642 232" fill="none" stroke="var(--vp-c-tip-1)" stroke-width="3" class="flow-bi" marker-start="url(#na-s)" marker-end="url(#na-s)" />
          <path d="M 326 135 L 434 135" fill="none" stroke="var(--vp-c-warning-1)" stroke-width="2.6" class="flow-bi" marker-start="url(#na-w)" marker-end="url(#na-w)" />

          <rect x="106" y="187" width="140" height="22" rx="5" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.3" />
          <text x="176" y="202" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="11.5" font-weight="600">TP=2 锁死 NODE</text>

          <rect x="514" y="187" width="140" height="22" rx="5" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
          <text x="584" y="202" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="11.5" font-weight="600">TP=2 锁死 NODE</text>

          <rect x="304" y="167" width="152" height="22" rx="5" fill="var(--vp-c-bg)" stroke="var(--vp-c-warning-1)" stroke-width="1.3" />
          <text x="380" y="182" text-anchor="middle" fill="var(--vp-c-warning-1)" font-size="11.5" font-weight="600">仅 EP=2 稀疏 Token 过 SYS</text>
        </g>

        <!-- Dynamic Flows: EP=4 -->
        <g v-show="mode === 'ep4'">
          <path d="M 176 80 L 176 108" fill="none" stroke="var(--vp-c-brand-1)" stroke-width="3" class="flow-fwd" marker-end="url(#na-p)" />
          <path d="M 584 80 L 584 108" fill="none" stroke="var(--vp-c-tip-1)" stroke-width="3.6" class="flow-fwd" marker-end="url(#na-s)" />
          <path d="M 504 162 L 504 228" fill="none" stroke="var(--vp-c-tip-1)" stroke-width="3.2" class="flow-fwd" marker-end="url(#na-s)" />
          <path d="M 664 162 L 664 228" fill="none" stroke="var(--vp-c-tip-1)" stroke-width="3.2" class="flow-fwd" marker-end="url(#na-s)" />
          <path d="M 326 135 L 434 135" fill="none" stroke="var(--vp-c-tip-1)" stroke-width="2" class="flow-bi" marker-start="url(#na-s)" marker-end="url(#na-s)" />

          <rect x="106" y="187" width="140" height="22" rx="5" fill="var(--vp-c-bg)" stroke="var(--vp-c-brand-1)" stroke-width="1.3" />
          <text x="176" y="202" text-anchor="middle" fill="var(--vp-c-brand-1)" font-size="11.5" font-weight="600">零 AllReduce · 专注热专家</text>

          <rect x="514" y="187" width="140" height="22" rx="5" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
          <text x="584" y="202" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="11.5" font-weight="600">空闲卡独立拉整专家</text>

          <rect x="310" y="167" width="140" height="22" rx="5" fill="var(--vp-c-bg)" stroke="var(--vp-c-tip-1)" stroke-width="1.3" />
          <text x="380" y="182" text-anchor="middle" fill="var(--vp-c-tip-1)" font-size="11.5" font-weight="600">仅传稀疏 Token (几KB)</text>
        </g>
      </svg>
    </div>

    <div class="numa-caption">
      <p v-show="mode === 'tp4'" class="cap-p">
        <strong>TP=4 / AdaOffload (HTP)：</strong>AdaOffload 考虑了 NUMA（权重分片可按本地 NUMA 拉取），但因 GPU 侧坚持用 TP 切分，导致每层全卡 <code>AllReduce</code> 必撞慢速 <code>SYS (UPI)</code>、4 卡必须同步锁步，且切分开销挤占显存（仅能常驻 <code>G=96</code>）→ 实测 BS=8 仅 <strong>63.6 tok/s</strong>、6k Prefill 仅 <strong>187 tok/s</strong>。
      </p>
      <p v-show="mode === 'ep2'" class="cap-p">
        <strong>EP=2 分层 (<code>moe_tp=2 × ep=2</code>)：</strong>把 <code>TP=2</code> 的 <code>AllReduce</code> 严严实实锁死在各自 NUMA 的 <code>NODE</code> 内部，跨 <code>SYS (UPI)</code> 只走稀疏的 <code>ep=2</code> Token 路由，既避开跨 UPI 全归约又缓解单卡倾斜 → 同为 <code>G=96</code> 下，BS=8 打到 <strong>67.6 tok/s</strong>（三者最高）。
      </p>
      <p v-show="mode === 'ep4'" class="cap-p">
        <strong>EP=4 + 非锁步空闲卡窃取：</strong>每卡存完整专家、零 <code>AllReduce</code>、省下 <strong>1.2 GiB/卡</strong> 换到 <code>G=128</code>（BS=8 达 <strong>76.4 tok/s</strong>、6k Prefill 达 <strong>285 tok/s</strong>）；更关键的是打破 4 卡锁步，允许 NUMA 1 空闲卡独立流式窃取 CPU 冷专家，与 NUMA 0 的 CPU 计算彻底错开 DDR4 带宽争用。
      </p>
    </div>
  </div>
</template>

<style scoped>
@keyframes flowDash {
  from { stroke-dashoffset: 24; }
  to { stroke-dashoffset: 0; }
}
@keyframes flowDashBi {
  from { stroke-dashoffset: 0; }
  to { stroke-dashoffset: 24; }
}
.flow-fwd { stroke-dasharray: 8 4; animation: flowDash 0.9s linear infinite; }
.flow-bi { stroke-dasharray: 6 5; animation: flowDashBi 0.95s linear infinite; }

.numa-diag {
  margin: 1.25rem 0;
  padding: 0.9rem 1rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
}
.numa-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-bottom: 0.65rem;
  margin-bottom: 0.75rem;
  border-bottom: 1px solid var(--vp-c-divider);
}
.numa-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.numa-tab {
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
.numa-tab.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-white);
}
.numa-pill {
  font-size: 12px;
  font-family: var(--vp-font-family-mono);
  color: var(--vp-c-text-2);
}
.numa-svg-wrap {
  width: 100%;
  overflow-x: auto;
}
.numa-svg {
  width: 100%;
  min-width: 600px;
  height: auto;
  display: block;
}
.numa-caption {
  margin-top: 0.7rem;
  padding-top: 0.65rem;
  border-top: 1px solid var(--vp-c-divider);
  font-size: 13px;
  line-height: 1.65;
  color: var(--vp-c-text-2);
}
.numa-caption strong {
  color: var(--vp-c-text-1);
}
.cap-p {
  margin: 0;
}
</style>
