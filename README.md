# Drama-Calender

> 当前仓库版本口径：`v1.6.0`
>
> 定位：面向剧迷的个人 Agent 应用

Drama-Calender 现在不再把自己定义成“北京观演检索工具的自然扩张版”，而是一个围绕 `Buffer -> Calendar -> Metadata` 展开的个人决策与沉淀系统。

`v1.5` 封存为“可部署全栈基线”，`v1.6` 开始承担方向重构：把杂乱排期信息洗成可判断的草稿，把确认过的安排安静地落进日历，再把长期选择沉淀成可回看的个人观剧档案。

## 当前产品骨架

### Buffer

Buffer 是新的第一入口，负责输入、解析、过滤和确认。

它对应的产品意图是：

- 接住排期文本、截图、图片或手工整理内容
- 把非结构化信息转成可比对的结构化草稿
- 帮用户围绕演员、卡司、场次做低打扰判断
- 只有确认后才把结果导入日历或状态层

当前代码里还没有独立的 `/buffer` 路由，现阶段由 `/search` 作为过渡承载壳。

### Calendar

Calendar 是现实生活里的落脚点。

它负责：

- 承接已经确认的安排
- 区分 `已买` 和 `想看未买`
- 用周 / 月视图整理现实时间
- 以低打扰的方式处理临近演出提醒

当前对应路由是 `/calendar`。

### Metadata

Metadata 是长期沉淀层，不是复杂 BI，也不是内容平台。

它会逐步沉淀：

- Total Log
- Cash Flow
- Time Spent
- Actor / Venue / Brand Frequency
- 观剧热力图

当前代码里还没有独立的 `/metadata` 页面，现阶段部分内容碎片化地分布在 `/tickets` 与 `/follow`。

## 当前代码里的过渡映射

- `/search`
  当前是 Buffer 的过渡壳。它还主要基于已有结构化数据做月份检索和筛选，后续会逐步接入输入解析和决策矩阵。
- `/calendar`
  当前主入口，也是最接近未来稳定形态的页面。
- `/tickets`
  当前承接已买、想看、已看状态；后续其中一部分会并入 Metadata。
- `/follow`
  当前承接关注和偏好碎片；后续不再作为最终信息架构主角。
- `/changes`
  继续保留为辅助判断入口，只看真正影响决策的变化。
- `/shows/:showId`
  单剧详情页，继续承担场次、票务、变化、快照和来源上下文。
- `/api/assistant/query`
  当前接口仍是查询式能力，但在产品口径上已经转向“解析与结构化引擎”的入口，而不是前台推荐主入口。

## 当前阶段

当前仓库的真实阶段是：

- `v1.5`
  可部署全栈基线，完成首页、检索、票夹、变化页和详情页闭环
- `v1.6`
  方向重构阶段，把产品骨架重新收束到 `Buffer -> Calendar -> Metadata`

本轮的重点不是继续把“全国来源骨架”写成唯一主线，而是先统一口径、统一优先级、统一下一步。

## 当前稳定能力

当前已经可运行的能力包括：

- `/calendar`
  游客态显示首页月历；登录后切到个人 event 月历承接。支持周 / 月切换、日期跳转、已买 / 想看承接和变化提醒位。
- `/search`
  过渡中的 Buffer 外壳。公开态支持按月份、城市、地区、类型、剧院、剧目、演员检索结构化场次；登录后已接入 Buffer draft 创建、校对和导入基础链路。
- `/tickets`
  票夹承接页。登录后按 event 级 `已购 / 想看 / 已看` 分组；游客态仍保留旧的 show 级 fallback。
- `/follow`
  过渡中的账户页。承接注册 / 登录、主题、关注演员、偏好区域和偏好类型。
- `/changes`
  决策变化入口。优先显示真正影响判断的更新。
- `/shows/:showId`
  单剧详情页。查看场次、多平台票务、变化、价格快照和来源动态；登录后可直接升级 event 级状态。
- `/preview/home` 与 `/preview/search`
  前端稳定预览入口，用于联调和验收。

## 当前已落地的私有能力基础

当前已经落地、但只在登录后启用的 API 与前端承接包括：

- 认证
  `POST /api/auth/register`、`POST /api/auth/login`、`GET /api/auth/me`
- Buffer 草稿
  `POST /api/buffer/drafts`、`GET /api/buffer/drafts/{draft_id}`、`PATCH /api/buffer/drafts/{draft_id}`、`POST /api/buffer/drafts/{draft_id}/import`
- 账户与个人场次
  `PATCH /api/me/settings`、`GET /api/me/event-selections`、`PATCH /api/me/event-selections/{selection_id}`
- 前端落点
  `/follow` 承接注册 / 登录和账户设置，`/search` 承接 Buffer draft 创建 / 校对 / 导入，`/calendar`、`/tickets`、`/shows/:showId` 消费个人 event selection

## 技术栈

- 前端：React 19 + Vite + TypeScript + PWA
- 后端：FastAPI + SQLAlchemy
- 数据库：SQLite（本地开发）/ Neon Postgres（生产）
- 同步：GitHub Actions 定时执行 `python -m ingestion.run_sync`
- 部署：Vercel（前端）+ Render（API）

## 当前数据覆盖

当前主线仍以北京官方来源为基线：

- `ncpa_official`
  国家大剧院官网
- `bjry_official`
  北京人艺官网
- `tqpac_official`
  天桥艺术中心官网

平台级 connector 和更多城市来源仍然保留，但现在被降级为支持性工程建设，而不是最近阶段的产品主叙事。当前路线定义仍可参考 [`ingestion/source_targets.py`](ingestion/source_targets.py)。

当前数据表与聚合层：

- `sources`
- `shows`
- `events`
- `changes`
- `signals`
- `ticketing_offers`
- `price_snapshots`
- `sync_runs`

当前已经落地的私有状态表：

- `users`
- `buffer_drafts`
- `buffer_draft_rows`
- `user_event_selections`

## 仓库结构

```text
.
├─ frontend/      # React + Vite + TypeScript + PWA
├─ backend/       # FastAPI + SQLAlchemy API
├─ ingestion/     # connector、同步管线、变化与票务聚合
├─ docs/          # 产品、战略、部署与方向重构文档
├─ scripts/       # 本地开发辅助脚本
├─ output/        # 历史静态产物，仅作参考
└─ CHANGELOG.md   # 阶段性变化记录
```

## 本地开发

### 1. 安装后端依赖

```powershell
python -m pip install -r backend\requirements.txt
python -m playwright install chromium
```

### 2. 安装前端依赖

```powershell
cd .\frontend
npm install
cd ..
```

### 3. 重建本地开发库

当 `backend/dev.db` 跟不上当前 schema 时，直接重建：

```powershell
python .\scripts\reset_dev_db.py --today 2026-04-13
```

### 4. 手动跑一次同步

```powershell
python -m ingestion.run_sync --today 2026-04-13
```

### 5. 启动后端

```powershell
python -m uvicorn backend.app.main:app --reload
```

- API: <http://127.0.0.1:8000>
- Docs: <http://127.0.0.1:8000/docs>

### 6. 启动前端

```powershell
cd .\frontend
npm run dev
```

- App: <http://127.0.0.1:5173>

## 常用检查

如果使用根目录 `package.json` 的管理脚本：

```powershell
npm run frontend:check
npm run backend:test
```

等价命令：

```powershell
cd .\frontend
npm run check
```

```powershell
python -m unittest discover -s backend/tests -p "test_*.py" -v
```

## 生产架构

```text
Vercel (frontend PWA)
    ->
Render (FastAPI API)
    ->
Neon Postgres
    <-
GitHub Actions sync-production.yml
```

这条链路意味着：

- `frontend/` 是唯一线上前端目录
- `backend/` 负责线上 API
- `ingestion/` 负责同步与聚合
- GitHub Actions 负责定时写生产库
- `output/` 与旧 Pages 链路不再作为正式发布方式

## 文档入口

建议按这个顺序理解仓库：

1. [README.md](README.md)
2. [docs/current-status.md](docs/current-status.md)
3. [CHANGELOG.md](CHANGELOG.md)
4. [docs/product-prd.md](docs/product-prd.md)
5. [docs/project-strategy.md](docs/project-strategy.md)
6. [docs/production-architecture.md](docs/production-architecture.md)
7. [docs/deployment-checklist.md](docs/deployment-checklist.md)
8. [docs/strategy-pivot-2026-04-13.md](docs/strategy-pivot-2026-04-13.md)
9. [docs/founder-intent.md](docs/founder-intent.md)
10. [docs/vibe-coding-playbook.md](docs/vibe-coding-playbook.md)

## 版本与 GitHub 管理

- 仓库当前版本口径统一为 `v1.6.0`
- `v1.5` 作为旧基线封存，不再继续充当当前主线
- 阶段性变化记录写入 [CHANGELOG.md](CHANGELOG.md)
- 默认展示应以 `master` 的最新可运行提交为准
- 对外版本建议使用 Git tag 或 GitHub Release 管理

## 当前边界

- 还没有真正独立的 `/buffer` 与 `/metadata` 路由
- assistant 还没有完成接口形态重构，当前仍沿用 `/api/assistant/query`
- Search 页还没有变成“演员 x 场次”的决策矩阵
- 已经有 `users / buffer_drafts / buffer_draft_rows / user_event_selections` 这条基础链路，但还没有独立 `/buffer` 页面、多草稿管理、图片 OCR 和最终形态矩阵
- 平台 connector 与更多城市来源仍处在支持性工程建设阶段
