# 我的学习笔记（GitHub Pages + VitePress）

这是一个基于 **VitePress** 构建的个人学习笔记知识库，支持：

- 左侧多栏目目录树导航 & 右侧文章大纲（TOC）
- 本地全文搜索（`Ctrl + K` / `⌘ + K`）
- LaTeX 数学公式渲染（行内 `$...$` 与块级 `$$...$$`）
- 代码块语法高亮、行号、特定行高亮与一键复制
- 深色 / 浅色外观模式自动切换
- GitHub Actions 一键自动构建部署到 GitHub Pages

## 本地预览与写作

```bash
# 1. 安装依赖（首次使用）
npm install

# 2. 启动本地开发预览（支持热更新）
npm run docs:dev

# 3. 本地构建静态产物（用于检查是否有失效链接或构建错误）
npm run docs:build
```

## 目录结构

```text
study-notes/
├── .github/workflows/deploy.yml  # GitHub Pages 自动部署工作流
├── docs/
│   ├── .vitepress/
│   │   ├── config.mts            # 站点标题、导航栏、侧边栏与搜索配置
│   │   └── theme/                # 自定义字体与主题配色
│   ├── public/favicon.svg        # 网站图标
│   ├── cs/                       # 计算机基础笔记
│   ├── dev/                      # 开发与工具笔记
│   ├── reading/                  # 读书与随笔笔记
│   ├── guide/                    # Markdown 与公式写作指南
│   └── index.md                  # 网站首页
└── package.json
```

## 发布到 GitHub Pages 步骤

1. 在 GitHub 上新建一个公开仓库（推荐命名为 `<你的用户名>.github.io`，也可以命名为 `study-notes` 等任意名称；配置文件已自动适配这两种路径）。
2. 在本地项目根目录执行初始化并推送到 `main` 分支：
   ```bash
   git init -b main
   git add .
   git commit -m "feat: 初始化个人学习笔记网站"
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```
3. 打开 GitHub 仓库的 **Settings -> Pages**，将 **Build and deployment -> Source** 设置为 **GitHub Actions**。
4. 等待 Actions 运行完成后，即可通过 `https://<你的用户名>.github.io/`（或 `https://<你的用户名>.github.io/<仓库名>/`）访问你的个人笔记网站。
