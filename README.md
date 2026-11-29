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
  components/   可复用组件（如榜单表格）
  data/         构建时读取的数据快照（电影、榜单）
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

## TMDB 配置（影视榜单用）

全球电影/电视剧/动漫榜单使用 TMDB + AniList。TMDB 需要免费 API 凭证：

1. 注册并登录 [TMDB](https://www.themoviedb.org/signup)
2. 打开 [Settings → API](https://www.themoviedb.org/settings/api)，申请 API Key
3. 复制 **API Read Access Token (v4)**（推荐），或 **API Key (v3)**
4. 在项目根目录的 `.env` 中填写（该文件已被 Git 忽略）：

```dotenv
# 推荐：v4 Read Access Token，只填 token，不要带 "Bearer " 前缀
TMDB_API_TOKEN=你的_token

# 备选：v3 API Key
# TMDB_API_KEY=你的_v3_key
```

5. 验证凭证：

```powershell
npm run check:tmdb
```

如果本地访问 TMDB 超时（Node 的 `fetch` 默认不读系统代理），在 `.env` 中加：

```dotenv
HTTPS_PROXY=http://127.0.0.1:10808
```

端口按你本机代理软件的混合端口填写。GitHub Actions 不需要配置代理。

6. GitHub Actions：在仓库 `Settings → Secrets and variables → Actions` 新建 Secret `TMDB_API_TOKEN`（或 `TMDB_API_KEY`），值与 `.env` 相同。部署时工作流会自动注入。

`.env.example` 是配置模板，可以提交；`.env` 包含真实密钥，已被 `.gitignore` 忽略，不要提交。

## 影视榜单

站点包含一个“影视榜单”页面，覆盖全球电影、电视剧和动漫：

- 电影：TMDB Top 100（`vote_count.gte=3000`，排除动画类型）
- 电视剧：TMDB Top 100（`vote_count.gte=3000`，排除动画/新闻/真人秀/脱口秀/肥皂剧）
- 动漫：TMDB 动画电影/剧集 + AniList 高分榜，去重后取前 50
- 更新：部署前自动刷新，失败时沿用仓库内快照

手动刷新：

```powershell
npm run update:rankings
```

需要 `.env` 中的 TMDB 凭证；本地访问 TMDB 如需代理，配置 `HTTPS_PROXY`。

### 已看筛选与上映时间

- 每行“标记已看”按钮：把影片标记为已看，状态保存在浏览器 `localStorage`。
- “只看未看”：隐藏当前分类中已看的影片。
- “上映时间”：按近一个月 / 近3个月 / 近6个月 / 近一年 / 近2年 / 近3年 / 近4年 / 近5年 / 近8年 / 近10年筛选。
- “清除本地已看记录”：清除浏览器本地保存的已看状态。
- 跨设备：把条目 ID 加入 `src/data/watched.json`（字符串数组），页面会合并本地与静态列表；条目 ID 可在页面 HTML 的 `data-item-id` 属性中查看。

## 部署

推送 `main` 分支后，GitHub Actions 会自动构建并发布到 GitHub Pages。

项目访问地址：

```text
https://148008shots.github.io/hari-notes/
```

首次部署完成后，还需要在 GitHub 仓库的 `Settings → Pages → Build and deployment → Source` 中选择 `GitHub Actions`。
