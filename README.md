# Beijing Theatre Planner

一个面向北京音乐剧、话剧爱好者的个人观剧情报系统。

它的核心目标不是只做一个静态演出日历，而是逐步升级成一个可以持续抓取、聚合、对比并展示变化的个人决策助手，帮你减少每天在多个平台之间来回搜信息、纠结要不要买票的时间。

## 当前项目状态

仓库当前已经明确进入 `React 前端 + Python API + 数据库 + ingestion 同步任务` 的全栈主线。

`scripts/` 和 `output/` 仍保留在仓库中，但它们的角色已经降级为迁移期桥接与历史参考，不再承接新功能开发。

当前这次重构的重点，是把项目从“单文件原型”升级成“可持续迭代的全栈骨架”。

## 新架构概览

当前主开发方向是这套结构：

```text
.
├─ frontend/      # React + Vite + TypeScript 手机端前端
├─ backend/       # FastAPI + SQLAlchemy API 服务
├─ ingestion/     # 同步任务、来源抓取与标准化 pipeline
├─ scripts/       # 旧抓取脚本，仅作迁移桥接与历史参考
├─ output/        # 旧静态产物目录，不再作为主线开发入口
└─ docs/          # 产品文档与项目战略文档
```

## 目录定位

这是仓库里的正式工作规则：

- 改页面：去 `frontend/`
- 改接口、数据库模型、后端查询能力：去 `backend/`
- 加数据源、同步任务、变化计算：去 `ingestion/`
- 写产品文档、路线图、约束说明：去 `docs/`

以下目录不是当前主线：

- `scripts/`
  只保留旧抓取逻辑和迁移桥接代码，不再作为新增功能入口。
- `output/`
  只视为旧静态页面产物目录，不再手工改页面；新页面一律在 `frontend/` 里开发。

执行层面的约定是：

- 不再继续迭代旧 Pages 页面
- 不再把 `output/` 当成前端工作目录
- 不再把 `scripts/` 当成长期的数据同步主目录
- 等新部署链路完全替代旧站后，可以直接移除旧 Pages 相关产物和部署流程

### 三层职责

- `frontend`
  只负责页面和交互，通过 API 读取数据。
- `backend`
  负责数据库、API、同步状态与查询接口。
- `ingestion`
  负责抓取开放源、计算变化、写入数据库。

## 当前已实现的新骨架

这一轮已经完成这些基础能力：

- React + Vite + TypeScript 前端工程已建立
- FastAPI 后端服务已建立
- SQLite 本地开发数据库已接通
- 已建立 `ingestion/sources/*` 作为官方抓取入口
- 已建立独立的 `ingestion/pipeline.py` 负责标准化、聚合与变化计算
- 已建立 `Signal` 数据层，用于承载官方动态和后续多源情报证据
- 已提供基础 API：
  - `GET /api/health`
  - `GET /api/meta`
  - `GET /api/calendar`
  - `GET /api/shows`
  - `GET /api/shows/:show_id`
  - `GET /api/changes`
  - `GET /api/signals`
  - `POST /api/sync/run`
- 已跑通第一阶段官方动态主链：
  - `NCPA` 官方资讯页
  - `北京人艺` 官方文章 API
  - `天桥艺术中心` 官网首页布局流
- 已支持 `source_update` 变化摘要，并在剧目详情中返回 `signals + price_snapshots`
- 前端已迁移出 4 个核心页面：
  - `/calendar`
  - `/watchlist`
  - `/changes`
  - `/shows/:showId`

## 本地开发快速开始

### 1. 安装 Python 依赖

```powershell
conda activate base
python -m pip install -r backend\requirements.txt
```

如需启用 `Playwright` 兜底抓取，请额外安装浏览器：

```powershell
python -m playwright install chromium
```

### 2. 安装前端依赖

```powershell
cd .\frontend
npm install
cd ..
```

### 3. 首次同步数据

```powershell
conda activate base
python -m ingestion.run_sync --today 2026-04-08
```

不传 `--today` 时会按当前日期同步。

### 4. 启动后端 API

```powershell
conda activate base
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

前端开发环境已经默认把 `/api` 代理到 `http://127.0.0.1:8000`。

## 环境配置

### 后端

参考：

- [backend/.env.example](/C:/Users/giant/Documents/New%20project/backend/.env.example)

当前实现里：

- 生产目标数据库：`Postgres`
- 本地开发默认数据库：`sqlite:///./backend/dev.db`

这意味着你现在本地可以先不装 Postgres，就能把整套开发链路跑起来；等部署时再切到 Postgres。

### 前端

参考：

- [frontend/.env.example](/C:/Users/giant/Documents/New%20project/frontend/.env.example)

如果前后端不是同域部署，可以设置：

```powershell
VITE_API_BASE_URL=https://your-api-domain.com
```

## 新架构下的工作链路

现在的标准开发链路是：

1. 运行 `ingestion` 同步数据
2. 数据写入数据库
3. FastAPI 暴露 API
4. React 前端调用 API 展示页面

也就是说，前端以后不再直接依赖 `shows.json`，而是依赖 API。

## 旧静态链路的当前定位

旧链路现在只保留作历史参考，不再参与新主线 runtime。

旧链路的核心入口仍然是：

- [update_theatre_calendar.py](/C:/Users/giant/Documents/New%20project/scripts/update_theatre_calendar.py)

当前新抓取主线已经切到：

- [ncpa.py](/C:/Users/giant/Documents/New%20project/ingestion/sources/ncpa.py)
- [bjry.py](/C:/Users/giant/Documents/New%20project/ingestion/sources/bjry.py)
- [pipeline.py](/C:/Users/giant/Documents/New%20project/ingestion/pipeline.py)

`scripts/update_theatre_calendar.py` 现在只保留作历史参考，不再被 `backend` 或 `ingestion` 的新同步链路导入。

## 文档入口

如果你想从“全局视角”理解项目，建议按这个顺序看：

1. [README.md](/C:/Users/giant/Documents/New%20project/README.md)
   看项目怎么跑、怎么开发
2. [product-prd.md](/C:/Users/giant/Documents/New%20project/docs/product-prd.md)
   看产品目标、用户痛点、数据源策略
3. [project-strategy.md](/C:/Users/giant/Documents/New%20project/docs/project-strategy.md)
   看整体战略、阶段路线和架构升级判断

## 当前开发优先级

当前最重要的不是继续在旧脚本上猛加功能，而是先把新架构打稳。

推荐优先级：

1. 稳定 API 和数据库模型
2. 稳定 React 前端的 4 个核心页面
3. 让 ingestion 与数据库同步更可靠
4. 再开始接入新数据源和新功能

## 日常开发 SOP

### 看改动

```powershell
git status
git diff
```

### 提交改动

```powershell
git add .
git commit -m "写这次改动内容"
git push
```

### 看最近历史

```powershell
git log --oneline --decorate -10
```

### 安全回滚

```powershell
git revert <commit_id>
git push
```

优先使用 `git revert`，不要轻易使用高风险的 `git reset --hard`。

## 基础验证命令

### Python 语法检查

```powershell
python -m py_compile backend\app\config.py backend\app\database.py backend\app\models.py backend\app\main.py backend\app\routers\signals.py backend\app\services\query_service.py backend\app\services\sync_service.py ingestion\common.py ingestion\pipeline.py ingestion\run_sync.py ingestion\sources\__init__.py ingestion\sources\ncpa.py ingestion\sources\bjry.py ingestion\sources\ncpa_signals.py ingestion\sources\bjry_signals.py ingestion\sources\tqpac_signals.py
```

### 运行一次同步

```powershell
python -m ingestion.run_sync --today 2026-04-08
```

### 查看最近官方动态

```powershell
curl http://127.0.0.1:8000/api/signals
```

### 前端构建

```powershell
cd .\frontend
npm run build
```

## 当前边界

- 现在已经接入 `official_open` 场次源和第一批 `official_closed` 官方动态源，但还没有接入真实的大麦 / 猫眼采集器
- `ticketing_platform` 和 `social_signal` 目前只完成了模型与接口预留，还没有落真实采集器
- 未匹配到剧目的 `Signal` 会保留在数据库里，作为后续规则完善和人工校对的情报箱
- `watchlist` 仍保存在浏览器本地，不做跨设备同步
- 新全栈架构已能本地运行，但生产托管部署还未完全切换
- GitHub Pages 旧站当前仍是线上主入口

## 后续演进方向

这轮重构完成后，下一阶段最适合做的是：

- 提升变化模型
- 接入票务平台
- 扩大官方动态覆盖面并提升 `Signal` 匹配质量
- 搭建社交情报收集箱和半自动校对能力

目标不是“做一个大而全的平台”，而是把它一步步做成一个每天真能替你省时间的个人观剧情报系统。
