# 部署清单

这份清单按“最小上线闭环”来写，目标是让你最短路径看到真实线上版本：

- 前端：Vercel
- API：Render
- 数据库：Neon
- 定时同步：GitHub Actions

## 1. 先准备资源

必须有：

- 一个 Vercel 账号
- 一个 Render 账号
- 一个 Neon 账号
- 这个 GitHub 仓库的 Actions Secrets 写入权限

建议有：

- 一个正式域名
- 一个日志查看入口
- 一个失败告警入口

不是本轮阻塞项：

- 自定义域名
- Web Push
- 原生 App 商店分发

## 2. 创建 Neon 生产库

操作目标：

- 新建一个 Postgres 数据库
- 获取生产连接串

连接串要求：

- 使用 `postgresql+psycopg://...`
- 至少带 `sslmode=require`

示例：

```env
DATABASE_URL=postgresql+psycopg://<user>:<password>@<host>/<database>?sslmode=require
```

验收：

- 连接串可用于 SQLAlchemy
- 你能在 Neon 控制台看到数据库实例

## 3. 确认自动部署分支

在绑定 Vercel 和 Render 之前，先确认 GitHub 仓库的默认分支。

当前本地仓库状态显示分支仍是：

```text
master
```

这意味着：

- 如果远端默认分支也还是 `master`，就先按 `master` 配自动部署
- 如果你准备统一切到 `main`，先在 GitHub 完成分支切换，再去绑定平台自动部署

稳定优先时，不建议一边改部署、一边临时改默认分支。

## 4. 部署 Render API

仓库里已经提供：

- `render.yaml`

Render 服务要求：

- Service Type：`web`
- Runtime：`python`
- Start Command：

```bash
uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT
```

- Health Check Path：`/api/health`

需要配置的环境变量：

- `DATABASE_URL`
- `FRONTEND_ORIGINS_RAW`
- `SYNC_TRIGGER_TOKEN`
- `API_TITLE`
- `SYNC_INTERVAL_HOURS`

推荐值：

```env
API_TITLE=Beijing Theatre Planner API
SYNC_INTERVAL_HOURS=4
FRONTEND_ORIGINS_RAW=https://<your-vercel-domain>
```

验收：

- Render 部署成功
- 打开 `https://<your-render-domain>/api/health` 返回 `200`

## 5. 部署 Vercel 前端

Vercel 项目设置：

- Root Directory：`frontend`
- Framework：Vite
- Node 版本：跟随仓库 `.nvmrc`，固定到 `24.x`

需要配置的环境变量：

```env
VITE_API_BASE_URL=https://<your-render-domain>
```

验收：

- Vercel 构建成功
- 可以打开 `/calendar`
- 前端请求 `/api/meta` 时走真实 Render API，不走本地代理

## 6. 配置 GitHub Actions 生产同步

仓库里已经提供：

- `.github/workflows/sync-production.yml`

你需要在 GitHub Secrets 里至少配置：

- `PROD_DATABASE_URL`

可选：

- `PROD_SYNC_TRIGGER_TOKEN`
  - 只有你后续还想保留外部手动触发 API 同步入口时才需要

工作流行为：

- 每 4 小时自动运行一次
- 支持 `workflow_dispatch` 手动触发
- 直接执行 `python -m ingestion.run_sync`
- 直接写 Neon，不经过 API

验收：

- 手动触发一次工作流
- Neon 中出现最新 `sync_runs / shows / events / changes / signals / price_snapshots`

## 7. 验证生产闭环

需要逐项确认：

- Render 的 `/api/health` 正常
- Render 的 `/api/meta` 返回真实数据
- Vercel 首页、想看页、变化页、详情页能正常读取生产 API
- 主题切换只重绘 UI，不重新请求全量数据
- 刷新后主题保持
- PWA 可安装
- service worker 更新后不会卡住旧缓存

## 8. 切断旧静态链路

本轮迁移完成后，以下内容不再作为正式上线流程：

- `.github/workflows/deploy-pages.yml`
- `GitHub Pages`
- `output/` 作为线上发布目录

`output/` 和 `scripts/update_theatre_calendar.py` 可以保留，但只作为历史参考。

## 9. 本地校验命令

前端：

```powershell
cd .\frontend
npm run check
```

后端 compile：

```powershell
python - <<'PY'
import pathlib
import py_compile

for root in (pathlib.Path("backend/app"), pathlib.Path("ingestion")):
    for path in root.rglob("*.py"):
        py_compile.compile(str(path), doraise=True)
print("Compiled backend/app and ingestion Python modules.")
PY
```

后端 smoke test：

```powershell
python - <<'PY'
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)
assert client.get("/api/health").status_code == 200
assert client.get("/api/meta").status_code == 200
print("Smoke test passed.")
PY
```
