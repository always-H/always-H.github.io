---
layout: page
title: 论文阅读笔记
---

<div class="notes-home">
  <header class="notes-header">
    <span class="notes-eyebrow">Paper Reading Notes</span>
    <h1 class="notes-title">论文阅读笔记</h1>
    <p class="notes-subtitle">记录大模型推理系统、异构计算与多卡并行架构等方向的论文精读与思考。</p>
  </header>

  <div class="notes-section-bar">
    <h2 class="notes-section-heading">论文列表</h2>
    <span class="notes-count">共 1 篇</span>
  </div>

  <div class="paper-list">
    <a class="paper-card" href="/reading/adaoffload">
      <div class="paper-meta">
        <span>2026-12-16</span>
        <span>·</span>
        <span class="paper-venue">arXiv:2611.10219</span>
        <span>·</span>
        <span>UC Berkeley 等</span>
      </div>
      <h3 class="paper-title">AdaOffload：面向多卡 MoE 推理的自适应专家卸载</h3>
      <p class="paper-summary">
        针对单机多卡显存受限的 MoE 推理场景，提出异构张量并行（HTP）解耦 GPU 与 CPU/NUMA 并行域，并结合离线争用建模与在线观测动态平衡 CPU 计算、PCIe 权重搬运与 GPU 计算开销。
      </p>
      <div class="paper-tags">
        <span class="paper-tag">MoE推理</span>
        <span class="paper-tag">多卡卸载</span>
        <span class="paper-tag">异构协同</span>
      </div>
    </a>
  </div>
</div>
