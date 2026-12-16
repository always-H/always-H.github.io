import { defineConfig } from 'vitepress'

// 在 GitHub Actions 中自动识别仓库名，兼容 username.github.io（根路径）和普通仓库（子路径）
function resolveBase(): string {
  const repoFull = process.env.GITHUB_REPOSITORY
  if (process.env.GITHUB_ACTIONS && repoFull) {
    const [owner, repo] = repoFull.split('/')
    if (repo && owner && repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
      return '/'
    }
    if (repo) {
      return `/${repo}/`
    }
  }
  return '/'
}

export default defineConfig({
  base: resolveBase(),
  lang: 'zh-CN',
  title: '学习笔记',
  description: '聚焦大模型推理系统、异构计算与并行架构的论文阅读笔记',
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${resolveBase()}favicon.svg` }]
  ],

  markdown: {
    math: true,
    lineNumbers: true
  },

  themeConfig: {
    logo: '/favicon.svg',
    siteTitle: '学习笔记',

    nav: [
      { text: '首页', link: '/' },
      { text: '论文阅读', link: '/reading/', activeMatch: '/reading/' }
    ],

    sidebar: {
      '/reading/': [
        {
          text: '论文阅读',
          items: [
            { text: '目录概览', link: '/reading/' },
            { text: 'AdaOffload：多卡 MoE 自适应卸载', link: '/reading/adaoffload' }
          ]
        }
      ]
    },

    outline: {
      level: [2, 3],
      label: '本页目录'
    },

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索',
            buttonAriaLabel: '搜索笔记'
          },
          modal: {
            noResultsText: '没有找到相关内容',
            resetButtonTitle: '清除搜索条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },

    docFooter: {
      prev: '上一篇',
      next: '下一篇'
    },

    lastUpdated: {
      text: '最后更新于',
      formatOptions: {
        dateStyle: 'short',
        timeStyle: 'short'
      }
    },

    darkModeSwitchLabel: '外观切换',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    sidebarMenuLabel: '目录菜单',
    returnToTopLabel: '返回顶部',

    socialLinks: [
      { icon: 'github', link: 'https://github.com/always-H/always-H.github.io' }
    ],

    footer: {
      copyright: '© 2026 always-H'
    }
  }
})
