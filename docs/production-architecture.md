# Beijing Theatre Planner 生产架构

## 当前正式拓扑

当前仓库的正式上线主线已经固定为：

```text
Vercel (React + Vite + PWA)
    ->
Render (FastAPI API)
    ->
Neon Postgres
    <-
GitHub Actions sync-production.yml
```

这里的关键点不是“多了几个平台”，而是把职责彻底拆清：

- Vercel 只负责前端静态资源和 PWA 交付
- Render 只负责 API，不承担浏览器抓取任务
- Neon 作为唯一生产数据库
- GitHub Actions 定时运行 `python -m ingestion.run_sync`，直接写生产库

## 已退役链路

以下内容现在都不再属于正式生产路径：

- `GitHub Pages`
- `output/` 作为线上交付物
- `scripts/update_theatre_calendar.py` 作为正式部署入口
- `.github/workflows/deploy-pages.yml`

`scripts/` 和 `output/` 仍可留在仓库里做历史参考，但不再决定线上版本。

## 为什么这样拆

这套结构的核心好处是稳定：

- 前端部署和数据同步解耦，不会因为一次抓取失败把前端卡死
- Render API 不需要安装 Playwright 浏览器，成本和运行风险更低
- 同步任务直接写 Neon，比“前端调 API 再触发同步”更可靠
- 前端切换主题或页面交互时只读 API，不碰同步链路

这也是当前最适合做成“稳定可运行 app 底座”的方式。

## 组件职责

### 前端：Vercel

- 工作目录：`frontend/`
- 运行时：Node `24.x`
- 交付形态：React + Vite + PWA
- 主要职责：
  - 决策驾驶舱首页
  - 想看页
  - 变化页
  - 单剧详情页
  - 主题切换与皮肤视觉层

前端不负责：

- 抓取数据源
- 直接写数据库
- 承担同步调度

### API：Render

- 启动命令：

```bash
uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT
```

- 健康检查：`/api/health`
- 工作目录：仓库根目录
- 运行时：Python `3.13.x`
- 主要职责：
  - 暴露 `/api/meta`
  - 暴露 `/api/calendar`
  - 暴露 `/api/shows`
  - 暴露 `/api/changes`
  - 暴露 `/api/signals`
  - 读取数据库并服务前端

Render API 不负责：

- 安装浏览器执行 Playwright 抓取
- 作为主同步调度器

### 数据库：Neon

- 数据库类型：Postgres
- 连接方式：`postgresql+psycopg://...`
- 主要职责：
  - 存储 `sync_runs`
  - 存储 `shows`
  - 存储 `events`
  - 存储 `changes`
  - 存储 `signals`
  - 存储 `price_snapshots`

本地开发仍然保留 SQLite 默认值，不改变日常开发体验。

### 同步：GitHub Actions

- 工作流文件：`.github/workflows/sync-production.yml`
- 触发方式：
  - 每 4 小时定时运行
  - `workflow_dispatch` 手动触发
- 运行内容：
  - 安装 Python 依赖
  - 安装 Playwright Chromium
  - 执行 `python -m ingestion.run_sync`
- 写入目标：Neon 生产库

## 环境变量分工

### 前端

- `VITE_API_BASE_URL=https://<render-api-domain>`

### Render API

- `DATABASE_URL=postgresql+psycopg://...`
- `FRONTEND_ORIGINS_RAW=https://<vercel-domain>`
- `SYNC_TRIGGER_TOKEN=<random-secret>`
- `API_TITLE=Beijing Theatre Planner API`
- `SYNC_INTERVAL_HOURS=4`

### GitHub Actions Secrets

- `PROD_DATABASE_URL`
- `PROD_SYNC_TRIGGER_TOKEN`
  - 仅在你后续仍想从外部调用 `POST /api/sync/run` 时才需要

## 自动部署与自动同步

当前闭环分两条线：

### 代码质量线

- 工作流：`.github/workflows/ci.yml`
- 负责：
  - 前端 `typecheck`
  - 前端 `lint`
  - 前端 `build`
  - 后端 Python compile
  - FastAPI smoke test

### 生产数据线

- 工作流：`.github/workflows/sync-production.yml`
- 负责：
  - 定时写生产库
  - 手动补跑生产同步

这两条线分开之后，CI 不再和生产数据同步混在一起。

## 运行稳定性的关键约束

- Node 固定到 `24.x`
- Python 固定到 `3.13.x`
- 前端生产域名必须进入 Render CORS 白名单
- 主题切换只影响视觉，不影响 API 请求和页面结构
- service worker 更新后不能把旧缓存长期钉死

## 运维约定

- `POST /api/sync/run` 保留为手动运维入口，但不是生产主同步路径
- 真正稳定的生产同步路径是 GitHub Actions 直接写 Neon
- 如果未来要做桌面 App，优先复用当前 PWA，再考虑 Tauri 壳
