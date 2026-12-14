# Git 常用工作流速查

## 1. 日常提交流程

```bash
# 查看当前工作区与暂存区状态
git status

# 添加修改到暂存区
git add .

# 提交并撰写清晰的 commit message
git commit -m "docs: 新增算法复杂度学习笔记"

# 推送到远程仓库
git push origin main
```

## 2. 分支管理

::: code-group

```bash [新建并切换分支]
git switch -c feat/new-notes
```

```bash [合并分支到 main]
git switch main
git merge feat/new-notes
```

```bash [删除已合并分支]
git branch -d feat/new-notes
```

:::

## 3. 常见后悔药

::: warning 操作前确认
涉及 `--hard` 的命令会丢弃未提交的工作区改动，执行前请先用 `git status` 或 `git diff` 检查。
:::

- **仅撤销最后一次 commit，保留修改在工作区**：
  ```bash
  git reset --soft HEAD~1
  ```
- **修改上一次提交的 commit 信息**：
  ```bash
  git commit --amend -m "docs: 更新 Git 速查笔记"
  ```
- **临时保存未完成修改，稍后恢复**：
  ```bash
  git stash push -m "wip"
  git stash pop
  ```
