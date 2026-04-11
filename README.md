# Drama-Calender

> 当前仓库版本口径：`v1.5.0`
>
> 定位：北京观演场次、票务与变化管理的个人 PWA

Drama-Calender 是一个面向北京观演用户的低焦虑个人工具，不做票务商城，也不做内容平台。当前主线已经进入 `v1.5`：用一个可部署的全栈仓库，把首页剧历、找场次、票夹、变化流、个人偏好和详情页收进同一个运行闭环。

## 当前在跑的能力

- `/calendar`
  首页剧历。支持周/月切换、农历/公历跳转、当天已买/想看安排、变化提醒。
- `/search`
  找场次页。支持按月份、地区、类型、剧院、剧目、演员收口检索。
- `/tickets`
  票夹管理中心。把已购、想看、已看统一收进一个页面。
- `/follow`
  个人中心。管理关注演员、偏好区域、偏好类型和主题风格。
- `/changes`
  最近变化中心。优先展示真正影响判断的更新。
- `/shows/:showId`
  单剧详情页。查看场次、跨平台票务、变化、价格快照和来源动态。
- `/preview/home` 与 `/preview/search`
  静态视觉验收入口，用于前端联调和截图验收。
- `/api/assistant/query`
  实验性自然语言推荐接口，当前以后端能力预留为主，还没有进入主导航。

## 技术栈

- 前端：React 19 + Vite + TypeScript + PWA
- 后端：FastAPI + SQLAlchemy
- 数据库：SQLite（本地开发）/ Neon Postgres（生产）
- 同步：GitHub Actions 定时执行 `python -m ingestion.run_sync`
- 部署：Vercel（前端）+ Render（API）

## 当前数据覆盖

当前已经纳入主线的连接器与来源：

- `ncpa_official`
  国家大剧院官网，提供场次与动态。
- `bjry_official`
  北京人艺官网，提供场次与动态。
- `tqpac_official`
  天桥艺术中心官网，当前主要提供动态信号。

当前数据表与聚合层：

- `sources`
- `shows`
- `events`
- `changes`
- `signals`
- `ticketing_offers`
- `price_snapshots`
- `sync_runs`

## 仓库结构

```text
.
├─ frontend/      # React + Vite + TypeScript + PWA
├─ backend/       # FastAPI + SQLAlchemy API
├─ ingestion/     # 连接器、同步管线、变化与票务聚合
├─ docs/          # 产品、部署、战略与当前状态文档
├─ scripts/       # 本地开发辅助脚本
├─ output/        # 历史静态产物，仅作参考
└─ CHANGELOG.md   # 版本演进记录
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
python .\scripts\reset_dev_db.py --today 2026-04-12
```

### 4. 手动跑一次同步

```powershell
python -m ingestion.run_sync --today 2026-04-12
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
python -m unittest backend.tests.test_search_filters -v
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
- `output/` 和旧 Pages 链路不再作为正式发布方式

## 文档入口

建议按这个顺序理解仓库：

1. [README.md](README.md)
2. [docs/current-status.md](docs/current-status.md)
3. [docs/founder-intent.md](docs/founder-intent.md)
4. [docs/product-prd.md](docs/product-prd.md)
5. [docs/production-architecture.md](docs/production-architecture.md)
6. [docs/deployment-checklist.md](docs/deployment-checklist.md)
7. [docs/project-strategy.md](docs/project-strategy.md)
8. [docs/vibe-coding-playbook.md](docs/vibe-coding-playbook.md)

## 版本与 GitHub 管理

- 仓库当前版本口径统一为 `v1.5.0`
- 版本变更记录写入 [CHANGELOG.md](CHANGELOG.md)
- 默认展示应以 `master` 的最新可运行提交为准
- 不再用提交信息里的 `v1.1`、`v1.2` 文案充当真实版本号
- 对外版本建议使用 Git tag 或 GitHub Release 管理

## 当前边界

- 票务平台连接器（大麦、猫眼）还在规划中，尚未进入正式同步主线
- `watch / bought / seen` 与个人偏好目前保存在浏览器本地
- 实验性 assistant 接口还没有接入主导航 UI
- `output/` 仍保留在仓库里，但仅作历史参考
