# 部署清单

这份清单对应当前 `v1.5` 正式方案：

- 前端：Vercel
- API：Render
- 数据库：Neon
- 定时同步：GitHub Actions

## 1. 先整理仓库

上线前先确认这几个 GitHub 条件：

- `master` 已经是当前可运行版本
- README、状态文档和 changelog 已更新到当前版本
- Actions 已开启
- 仓库 Secrets 可写

## 2. 创建生产数据库

在 Neon 中创建 Postgres，并准备连接串：

```env
DATABASE_URL=postgresql+psycopg://<user>:<password>@<host>/<database>?sslmode=require
```

要求：

- 可直接给 SQLAlchemy 使用
- 生产环境走 `psycopg`

## 3. 部署 Render API

仓库已提供：

- `render.yaml`

关键环境变量：

```env
DATABASE_URL=postgresql+psycopg://...
FRONTEND_ORIGINS_RAW=https://<your-vercel-domain>
SYNC_TRIGGER_TOKEN=<random-secret>
API_TITLE=北京演出日历 / Beijing Performance Calendar API
SYNC_INTERVAL_HOURS=4
```

上线后检查：

- `/api/health` 返回 `200`
- `/api/meta` 返回真实统计
- `/docs` 可打开

## 4. 部署 Vercel 前端

推荐设置：

- Root Directory：`frontend`
- Framework：`Vite`
- Node：`24.x`

前端环境变量：

```env
VITE_API_BASE_URL=https://<your-render-domain>
```

上线后检查：

- `/calendar`
- `/search`
- `/tickets`
- `/follow`
- `/changes`

这些路由都应能正常打开，不再读旧静态产物。

## 5. 配置 GitHub Actions 同步

仓库已提供：

- `.github/workflows/sync-production.yml`

至少需要的 Secret：

```env
PROD_DATABASE_URL=postgresql+psycopg://...
```

当前 workflow 会：

- 每 4 小时自动执行
- 支持手动触发
- 安装 Python 依赖
- 安装 Playwright Chromium
- 执行 `python -m ingestion.run_sync`

## 6. 上线后验收

### 数据库侧

- `sync_runs` 有新增记录
- `shows`、`events`、`changes`、`signals`、`ticketing_offers`、`price_snapshots` 均有数据

### 页面侧

- 首页能看到真实数据
- 找场次页能按月检索
- 票夹页可以读取本地状态和剧目索引
- 详情页能看到票务、变化和快照

### 运维侧

- Render API 不报 CORS 错误
- GitHub Actions 可手动补跑
- Vercel 前端能连上 Render API

## 7. 本地验证命令

```powershell
npm run frontend:check
```

```powershell
npm run backend:test
```

如果没有使用根目录脚本：

```powershell
cd .\frontend
npm run check
```

```powershell
python -m unittest backend.tests.test_search_filters -v
```

## 8. 发布收口

每次要把“当前运行版本”推到 GitHub 时，建议一起做完：

1. 更新 `README.md`
2. 更新 `docs/current-status.md`
3. 更新 `CHANGELOG.md`
4. 打版本 tag
5. 推送默认分支和 tag
