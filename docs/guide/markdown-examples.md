# Markdown 与公式写作指南

本页面汇总了写学习笔记时最常用的排版语法，方便随时参考。

## 1. 提示框（Custom Containers）

::: info 信息提示
用于补充背景知识或参考资料。
:::

::: tip 技巧建议
用于总结高效技巧、最佳实践或记忆口诀。
:::

::: warning 注意事项
用于提醒常见坑点或前置条件。
:::

::: danger 危险警告
用于强调不可逆操作或严重错误。
:::

::: details 点击展开参考答案或推导过程
折叠内容默认收起，非常适合在刷题笔记或复习卡片中隐藏答案！
:::

## 2. 数学公式（LaTeX）

- **行内公式**：使用单个美元符号包裹，例如勾股定理 $a^2 + b^2 = c^2$、欧拉公式 $e^{i\pi} + 1 = 0$。
- **块级公式**：使用双美元符号 `$$ ... $$` 独占一行：

$$
\nabla \cdot \mathbf{E} = \frac{\rho}{\varepsilon_0}, \qquad \int_{-\infty}^{+\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## 3. 代码高亮与行高亮

支持指定语言、高亮特定行（如 `{2,4-5}`）以及一键复制：

```ts{2,4}
function greet(name: string): string {
  const message = `你好，${name}！`
  // 上面这一行会被高亮
  return message
}
```

## 4. 任务清单（To-Do List）

- [x] 初始化 VitePress 学习笔记站点
- [x] 配置本地全文搜索与 LaTeX 公式
- [ ] 写完第一篇正式学习笔记
- [ ] 推送到 GitHub 开启 GitHub Pages
