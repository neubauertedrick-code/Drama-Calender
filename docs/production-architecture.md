# Drama-Calender 生产架构

## 1. 架构目标

当前生产架构服务的是一个个人观演工具，不是高并发内容平台。因此目标非常明确：

- 前端稳定可访问
- API 只负责读写和查询
- 同步任务独立运行
- 数据模型保留主场次与平台票务的分层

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
- 承担首页、找场次、票夹、个人中心、变化页和详情页
- 只消费 API，不负责抓取和同步

### `backend/`

- FastAPI + SQLAlchemy
- 承担查询接口、同步触发接口和实验性 assistant 接口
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

## 5. 当前连接器基线

已进入主线：

- `ncpa_official`
- `bjry_official`
- `tqpac_official`

规划中的下一批目标在 [`ingestion/source_targets.py`](../ingestion/source_targets.py)：

- `damai_platform`
- `maoyan_platform`
- 更广范围的官方场馆来源

## 6. 环境变量

### 后端

```env
DATABASE_URL=postgresql+psycopg://...
FRONTEND_ORIGINS_RAW=https://<your-vercel-domain>
SYNC_TRIGGER_TOKEN=<random-secret>
API_TITLE=北京演出日历 / Beijing Performance Calendar API
SYNC_INTERVAL_HOURS=4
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

## 8. 当前架构判断

这套架构已经足够支撑 `v1.5`：

- 页面数量已经从单页工具扩展到完整日常工作流
- 数据模型已经不再是简单 payload 存档
- 同步、查询、部署三条线已经分开

下一阶段不该推翻这套结构，而是继续在它上面扩 connector、扩票务能力、扩版本管理流程。
