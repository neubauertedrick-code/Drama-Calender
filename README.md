# Beijing Theatre Planner

一个面向北京音乐剧、话剧爱好者的个人观剧情报系统。

当前主线已经切到真正可部署的全栈结构：前端不再依赖 `output/` 静态产物，线上数据来自真实 API 和真实数据库，同步任务由独立生产工作流负责。

## 正式生产主线

当前推荐并已落地到仓库配置里的上线拓扑是：

```text
Vercel (frontend PWA)
    ->
Render (FastAPI API)
    ->
Neon Postgres
    <-
GitHub Actions scheduled sync
```

这意味着：

- `frontend/` 是唯一线上前端工作目录
- `backend/` 承担正式 API 服务
- `ingestion/` 承担生产同步逻辑
- `.github/workflows/sync-production.yml` 负责每 4 小时写一次生产库
- `.github/workflows/deploy-pages.yml` 已下线，`GitHub Pages + output/` 不再是正式发布链路

## 最小上线步骤

如果你现在要把这套项目真正跑上线，最小闭环就是这 5 步：

1. 在 Neon 创建生产 Postgres，并拿到连接串
2. 确认 GitHub 仓库默认分支
   - 当前本地仓库分支仍是 `master`；如果远端默认分支也还是 `master`，就先按 `master` 接自动部署，别一上来强改分支名
3. 在 Render 通过仓库里的 `render.yaml` 创建 API 服务，填好后端环境变量
4. 在 Vercel 以 `frontend/` 为工作目录创建前端项目，填好 `VITE_API_BASE_URL`
5. 在 GitHub Secrets 里配置 `PROD_DATABASE_URL`，启用 `sync-production.yml`
6. 手动触发一次 `sync-production.yml`，确认数据库有真实数据，再打开前端验收

详细资源准备和逐项配置看：

- [docs/production-architecture.md](/C:/Users/giant/Documents/New%20project/docs/production-architecture.md)
- [docs/deployment-checklist.md](/C:/Users/giant/Documents/New%20project/docs/deployment-checklist.md)

## 仓库结构

```text
.
├─ frontend/      # React + Vite + TypeScript + PWA
├─ backend/       # FastAPI + SQLAlchemy API
├─ ingestion/     # 数据抓取、标准化、变化计算、写库
├─ scripts/       # 历史脚本，仅保留参考价值
├─ output/        # 历史静态产物，仅保留参考价值
└─ docs/          # 生产部署、产品和战略文档
```

正式开发约定：

- 改界面和交互：去 `frontend/`
- 改 API、查询和数据库模型：去 `backend/`
- 改同步、抓取和变化计算：去 `ingestion/`
- 改部署和产品文档：去 `docs/`

不是当前主线的目录：

- `scripts/`
  只保留旧抓取逻辑的历史参考，不再承接正式生产部署。
- `output/`
  只保留旧静态页面产物，不再作为线上交付物。

## 当前能力范围

当前仓库已经具备这些基础能力：

- React + Vite + TypeScript 前端工程
- FastAPI 后端服务
- SQLite 本地开发默认库
- Postgres 生产部署路径
- 官方场次与官方动态的 ingestion 主链
- `signals`、`changes`、`price_snapshots` 等决策数据层
- 决策驾驶舱首页、想看页、变化页、剧目详情页
- 手动主题切换与 token 化主题架构
- PWA 安装能力与 service worker 更新控制

当前开放的核心 API：

- `GET /api/health`
- `GET /api/meta`
- `GET /api/calendar`
- `GET /api/shows`
- `GET /api/shows/:show_id`
- `GET /api/changes`
- `GET /api/signals`
- `POST /api/sync/run`

说明：

- `POST /api/sync/run` 仍保留作为手动运维入口
- 生产环境的主同步路径不是这个接口，而是 GitHub Actions 直接运行 `python -m ingestion.run_sync` 写 Neon

## 环境文件

本地开发和生产部署现在分开维护：

- 本地开发：
  - [backend/.env.example](/C:/Users/giant/Documents/New%20project/backend/.env.example)
  - [frontend/.env.example](/C:/Users/giant/Documents/New%20project/frontend/.env.example)
- 生产模板：
  - [backend/.env.production.example](/C:/Users/giant/Documents/New%20project/backend/.env.production.example)
  - [frontend/.env.production.example](/C:/Users/giant/Documents/New%20project/frontend/.env.production.example)

默认规则：

- 本地后端默认用 `sqlite:///./backend/dev.db`
- 生产后端统一用 Neon Postgres
- 本地前端默认走 Vite `/api` 代理
- 生产前端通过 `VITE_API_BASE_URL` 直连 Render API

## 本地开发

### 1. 安装 Python 依赖

```powershell
python -m pip install -r backend\requirements.txt
```

如需启用 Playwright 浏览器抓取：

```powershell
python -m playwright install chromium
```

### 2. 安装前端依赖

```powershell
cd .\frontend
npm install
cd ..
```

### 3. 运行一次同步

```powershell
python -m ingestion.run_sync --today 2026-04-09
```

### 4. 启动后端 API

```powershell
python -m uvicorn backend.app.main:app --reload
```

默认地址：

- API: <http://127.0.0.1:8000>
- Docs: <http://127.0.0.1:8000/docs>

### 5. 启动前端开发服务器

```powershell
cd .\frontend
npm run dev
```

默认地址：

- <http://127.0.0.1:5173>

## 代码质量与验证

项目当前固定运行时版本：

- Node `24.x`
- Python `3.13.x`

常用验证命令：

```powershell
cd .\frontend
npm run check
```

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

## 文档入口

如果你要快速理解项目，建议按这个顺序看：

1. [README.md](/C:/Users/giant/Documents/New%20project/README.md)
2. [docs/production-architecture.md](/C:/Users/giant/Documents/New%20project/docs/production-architecture.md)
3. [docs/deployment-checklist.md](/C:/Users/giant/Documents/New%20project/docs/deployment-checklist.md)
4. [docs/product-prd.md](/C:/Users/giant/Documents/New%20project/docs/product-prd.md)
5. [docs/project-strategy.md](/C:/Users/giant/Documents/New%20project/docs/project-strategy.md)

## 当前边界

- 现在已接入第一批官方开放源和官方动态源，但还没有接入真实的大麦 / 猫眼采集器
- `watchlist` 仍保存在浏览器本地，不做跨设备同步
- `scripts/` 与 `output/` 仍留在仓库里，但只做历史参考
- 正式生产同步先放在 GitHub Actions，不在 Render 上跑浏览器抓取

## 后续演进方向

在最小上线闭环稳定之后，下一阶段最值得做的是：

- 扩大官方动态和票务来源覆盖面
- 提升 `Signal` 匹配质量和变化判断质量
- 引入推荐主题和更完整的皮肤包
- 评估 Tauri 桌面壳，把这套 PWA 包成桌面 App
