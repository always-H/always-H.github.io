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
  title: '我的学习笔记',
  description: '记录日常学习、技术探索与读书思考的个人知识库',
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
    siteTitle: '我的学习笔记',

    nav: [
      { text: '首页', link: '/' },
      { text: '计算机基础', link: '/cs/', activeMatch: '/cs/' },
      { text: '开发与工具', link: '/dev/', activeMatch: '/dev/' },
      { text: '读书与随笔', link: '/reading/', activeMatch: '/reading/' },
      { text: '写作指南', link: '/guide/markdown-examples', activeMatch: '/guide/' }
    ],

    sidebar: {
      '/cs/': [
        {
          text: '计算机基础',
          items: [
            { text: '目录概览', link: '/cs/' },
            { text: '算法复杂度与渐近分析', link: '/cs/algorithms-complexity' }
          ]
        }
      ],
      '/dev/': [
        {
          text: '开发与工具',
          items: [
            { text: '目录概览', link: '/dev/' },
            { text: 'Git 常用工作流速查', link: '/dev/git-workflow' }
          ]
        }
      ],
      '/reading/': [
        {
          text: '读书与随笔',
          items: [
            { text: '目录概览', link: '/reading/' },
            { text: 'AdaOffload：多卡 MoE 自适应卸载', link: '/reading/adaoffload' },
            { text: '阅读笔记模板', link: '/reading/reading-template' }
          ]
        }
      ],
      '/guide/': [
        {
          text: '写作与排版',
          items: [
            { text: 'Markdown 与公式写作指南', link: '/guide/markdown-examples' }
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
            buttonText: '搜索笔记',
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

    // GitHub 仓库链接
    socialLinks: [
      { icon: 'github', link: 'https://github.com/always-H/always-H.github.io' }
    ],

    footer: {
      message: '基于 VitePress 构建 · 保持好奇，持续记录',
      copyright: 'Copyright © 2026'
    }
  }
})
