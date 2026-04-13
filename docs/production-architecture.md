# Drama-Calender 生产架构

## 1. 架构目标

当前生产架构服务的是一个面向剧迷的个人 Agent 应用，而不是高并发内容平台。

这套架构现在要服务的产品骨架是：

- `Buffer`
- `Calendar`
- `Metadata`

因此目标非常明确：

- 前端稳定可访问
- API 负责查询、解析入口和同步触发
- 同步任务独立运行
- 数据模型为输入整理、日历承接和长期沉淀保留扩展空间

## 2. 正式链路

```text
Vercel (frontend PWA)
    ->
Render (FastAPI API)
    ->
Neon Postgres
    <-
GitHub Actions sync-production.yml
```

## 3. 模块职责

### `frontend/`

- React + Vite + TypeScript + PWA
- 当前承接 `/calendar / search / tickets / follow / changes / shows/:showId`
- 在产品口径上分别映射到 `Calendar`、`Buffer` 过渡壳、Metadata 碎片承载与辅助页面
- `/follow` 承接注册 / 登录与账户设置，`/search` 承接 draft 创建 / 校对 / 导入，`/tickets` 与 `/shows/:showId` 消费 event selection
- 只消费 API，不负责抓取和同步

### `backend/`

- FastAPI + SQLAlchemy
- 承担查询接口、同步触发接口和 assistant 入口
- 当前已经追加 `auth / me / buffer` 私有路由，承接账户、草稿和 event 选择
- assistant 现在按“解析与结构化引擎”的产品定位理解，而不是前台推荐系统
- 不直接承担浏览器抓取任务

### `ingestion/`

- connector 注册
- 数据抓取
- 主场次归并
- 变化计算
- 票务快照与来源动态聚合

### GitHub Actions

- 定时执行 `python -m ingestion.run_sync`
- 将最新数据写入生产数据库
- 与前端部署解耦

## 4. 当前数据库实体

- `sources`
  来源定义与元数据
- `shows`
  剧目聚合视图
- `events`
  场次主表
- `changes`
  决策相关变化记录
- `signals`
  来源动态信号
- `ticketing_offers`
  平台级票务视图
- `price_snapshots`
  价格与状态时间序列
- `sync_runs`
  同步历史与元信息
- `users`
  轻量账户与主题、偏好
- `buffer_drafts`
  Buffer 输入草稿
- `buffer_draft_rows`
  草稿拆行、校对与匹配结果
- `user_event_selections`
  登录用户的 event 级状态层

这意味着当前已经不只是“未来会有草稿链路”，而是已经落地了登录、草稿、导入和 event selection 这条私有基础设施；未来还会继续往独立 `/buffer` 页面和 Metadata 沉淀层推进。

## 5. 当前连接器基线

已进入主线：

- `ncpa_official`
- `bjry_official`
- `tqpac_official`

规划中的平台与更多城市来源仍保留在 [`ingestion/source_targets.py`](../ingestion/source_targets.py)，但它们现在被定位为支持性工程能力，而不是最近阶段的唯一主叙事。

## 6. 环境变量

### 后端

```env
DATABASE_URL=postgresql+psycopg://...
FRONTEND_ORIGINS_RAW=https://<your-vercel-domain>
SYNC_TRIGGER_TOKEN=<random-secret>
API_TITLE=Drama-Calender API / Theatre Buffer, Calendar & Metadata
SYNC_INTERVAL_HOURS=4
AUTH_JWT_SECRET=<generate-a-random-secret>
AUTH_TOKEN_TTL_HOURS=336
```

### 前端

```env
VITE_API_BASE_URL=https://<your-render-domain>
```

### GitHub Actions Secrets

```env
PROD_DATABASE_URL=postgresql+psycopg://...
```

## 7. 运行约束

- 生产同步优先走 GitHub Actions，不依赖本地机器常驻
- Render 只跑 API，不跑 Playwright 常驻任务
- 前端部署失败不应影响数据库中的既有数据
- 某个来源抓取失败，也不应阻塞整个主场次浏览
- 当前已经有私有登录、草稿、导入和 event selection 链路，但还没有真正独立的 `/buffer` 页面与 Metadata 首页，文档必须承认这一点

## 8. 当前架构判断

这套技术架构仍然足够支撑当前阶段：

- `v1.5` 留下了稳定可部署的全栈基线
- `v1.6` 不需要推翻拓扑，只需要重排产品优先级和解释方式
- auth / draft / import / event selection 这条基础设施已经能支撑下一阶段演进
- 下一阶段最值得做的是在现有链路上补 Buffer 输入闭环与 Metadata 沉淀层

下一阶段不该再写成“继续扩 connector 就等于产品进展”，而应该写成：

- 先把 Buffer 跑通
- 再把 Calendar 承接做扎实
- 再补 Metadata 和真实导入链路
- 最后继续做 connector 与票务深度
