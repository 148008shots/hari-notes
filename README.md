# hari-Notes

一个使用 [Astro](https://astro.build) 构建的中文个人知识站。站点目标是让项目记录和长期笔记都能通过 Markdown 与 Git 持续维护。

## 本地运行

```powershell
npm install
npm run dev
```

浏览器打开终端提示的地址即可预览。

## 生产构建

```powershell
npm run build
npm run preview
```

构建结果输出到 `dist/`。

## 目录结构

```text
src/
  content/
    notes/       笔记 Markdown
    projects/    项目 Markdown
  content.config.ts  内容字段定义
  layouts/       共享页面布局
  lib/           路径和格式化辅助函数
  pages/         首页、列表页、详情页、关于页
  styles/        全局样式
```

## 新增笔记

在 `src/content/notes/` 创建一个 Markdown 文件：

```markdown
---
title: "笔记标题"
description: "一句话描述这篇笔记。"
date: 2026-11-16
tags: ["标签"]
---

## 背景

## 结论

## 后续复核
```

保存后执行 `npm run dev` 查看效果；确认无误后提交并推送。

## 新增项目

在 `src/content/projects/` 创建一个 Markdown 文件：

```markdown
---
title: "项目名称"
description: "一句话说明项目解决什么问题。"
status: "active"
stack: ["Astro", "Markdown"]
links:
  - label: "GitHub"
    url: "https://github.com/your-name/your-repo"
featured: true
---

## 项目背景

## 当前能力

## 下一步
```

`status` 可用值：`active`、`paused`、`completed`。

## 电影榜单

站点包含一个“近期院线”页面，数据来自豆瓣“正在热映”片单。每次部署前会自动刷新电影数据（失败时沿用仓库内的快照），并按每周一 08:00（Asia/Shanghai）的定时任务自动部署。

手动刷新快照：

```powershell
npm run update:movies
```

脚本会生成 `src/data/movies.json` 和 `public/movies/` 下的海报。豆瓣接口有 IP 限流，脚本使用 `subject_abstract` 接口并限制请求频率；若抓取失败，保留旧快照，不影响构建。

## 部署

推送 `main` 分支后，GitHub Actions 会自动构建并发布到 GitHub Pages。

项目访问地址：

```text
https://148008shots.github.io/hari-notes/
```

首次部署完成后，还需要在 GitHub 仓库的 `Settings → Pages → Build and deployment → Source` 中选择 `GitHub Actions`。

