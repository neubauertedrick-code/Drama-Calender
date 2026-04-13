# 部署清单

这份清单对应当前 `v1.6` 口径：

- 前端：Vercel
- API：Render
- 数据库：Neon
- 定时同步：GitHub Actions

注意：`v1.6` 改的是产品骨架和仓库口径，不是生产拓扑。技术部署方式保持不变，但产品解释需要统一到 `Buffer -> Calendar -> Metadata`。

## 1. 先整理仓库

上线前先确认这几个 GitHub 条件：

- `master` 已经是当前可运行版本
- README、状态文档和 changelog 已更新到 `v1.6.0`
- `.github/workflows/sync-production.yml` 的 `API_TITLE` 已和仓库默认值对齐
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
API_TITLE=Drama-Calender API / Theatre Buffer, Calendar & Metadata
SYNC_INTERVAL_HOURS=4
AUTH_JWT_SECRET=<generate-a-random-secret>
AUTH_TOKEN_TTL_HOURS=336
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

这些路由都应能正常打开。当前产品口径虽然已经切到 `Buffer / Calendar / Metadata`，但线上仍由这些过渡路由承载。

登录后继续检查：

- `/follow` 可完成注册 / 登录 / 保存账户设置
- `/search` 可创建 Buffer draft、保存校对结果并导入
- `/tickets` 会切到 event 级票夹
- `/shows/:showId` 会读取个人 event 选择并允许升级状态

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

- `/calendar` 能作为现实安排落脚点正常读取数据
- `/search` 仍能作为 Buffer 过渡壳正常读取结构化场次
- `/tickets` 与 `/follow` 仍能承接当前状态碎片
- `/shows/:showId` 能看到票务、变化和快照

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
python -m unittest discover -s backend/tests -p "test_*.py" -v
```

## 8. 发布收口

每次要把“当前运行版本”推到 GitHub 时，建议一起做完：

1. 更新 `README.md`
2. 更新 `docs/current-status.md`
3. 更新 `CHANGELOG.md`
4. 打版本 tag
5. 推送默认分支和 tag
