# Changelog

这个文件用来记录项目里“值得以后回头查”的阶段性变化。

记录原则：

- 只记高价值变化，不记零碎小改动
- 每次一轮功能、架构或部署变化结束后补一条
- 详细代码差异仍然以 Git commit 历史为准

## 2026-04-12

### v1.5 版本收口、仓库文档重写与 GitHub 管理基线

这一轮不是继续扩一个新页面，而是把已经做出来的 1.5 能力真正收成“GitHub 上能看懂、团队接手能运行、后续发布有版本口径”的仓库基线。

核心变化：

- 文档
  - 重写 `README.md`，统一到 `v1.5.0` 口径
  - 新增并重写 `docs/current-status.md`
  - 重写 `docs/product-prd.md`
  - 重写 `docs/production-architecture.md`
  - 重写 `docs/deployment-checklist.md`
  - 重写 `docs/project-strategy.md`
- GitHub 管理
  - 不再使用提交信息里的 `v1.1`、`v1.2` 作为真实版本口径
  - 准备用 `CHANGELOG + Git tag + 默认分支最新提交` 管理版本
  - 清理仓库里的本地缓存与测试产物噪音
- 仓库元数据
  - 更新根目录 `package.json` 版本、仓库地址与常用管理脚本
  - 校正后端环境样例中的项目标题
  - 补充 `.gitignore`，忽略 `.codex_tmp`、`.npm-cache`、`frontend/test-results` 等临时目录

当前结果：

- 当前仓库终于能明确回答“现在跑到哪个版本”
- 文档描述开始和实际代码结构对齐
- GitHub 首页、部署文档和本地开发入口可以按同一口径维护

## 2026-04-09

### 手机端界面雏形与生产部署脚手架

本轮把“后端主链已经跑通”的仓库，继续推进到“今天可以本地打开真实前端界面，并开始具备正式生产部署脚手架”。

核心变化：

- `frontend/`
  - 首页从普通列表页推进到“决策驾驶舱”式手机端界面
  - 补充 `FocusShowCard`、`ThemePicker`、`dashboard` 视图模型和主题系统
  - 重做 `calendar / watchlist / changes / show detail` 的展示层，让真实数据能在本地前端完整浏览
  - service worker、`manifest`、Vercel 头配置和环境变量样例继续向正式 PWA 交付靠拢
- 部署与环境样例
  - 新增 `.nvmrc`、`.python-version`
  - 补充 `backend/.env.production.example` 与 `frontend/.env.production.example`
  - 更新本地 `.env.example`，把本地开发与生产配置边界写清楚
- 生产部署脚手架
  - 新增 `render.yaml`
  - 新增 `.github/workflows/sync-production.yml`
  - 用“Render API + GitHub Actions 定时同步”替代旧 `deploy-pages.yml` 作为主生产路线
- 文档
  - 补充 `docs/production-architecture.md`
  - 补充 `docs/deployment-checklist.md`
  - 更新 `README.md` 与 `docs/project-strategy.md`，把“本地预览 -> 生产闭环”的下一阶段路径写清楚

当前结果：

- 今天已经可以本地打开新的 React 手机端界面，并读取真实数据库数据
- 仓库开始具备 `Vercel + Render + Neon + GitHub Actions` 这一套正式部署骨架
- 旧 Pages 链路进一步退出主线，后续可以围绕新前端体验和生产上线继续收口
### 官方动态 Signal 主链落地

本轮把系统从“只看结构化场次和票务摘要”推进到了“场次 + 官方动态 Signal”双主线。

核心变化：

- `backend/app/models.py`
  - 新增 `Signal` 表，承载官方动态与后续多源情报证据
  - `show_id` 允许为空，未匹配信号不会丢失
- `ingestion/common.py`
  - 新增 `FetchedSignal`
  - 增加信号摘要、发布时间解析、稳定 ID 生成、Playwright 兜底抓取等通用工具
- `ingestion/sources/ncpa_signals.py`
  - 接入国家大剧院官方资讯页
- `ingestion/sources/bjry_signals.py`
  - 接入北京人艺官方文章 API 与详情补全
- `ingestion/sources/tqpac_signals.py`
  - 接入天桥艺术中心官网首页布局流，并保留 Playwright 兜底
- `ingestion/pipeline.py`
  - 同时处理 `events + signals + changes`
  - 新增 `source_update` 变化生成逻辑
  - 新信号只在首次发现且成功匹配剧目时生成摘要，重复同步不会重复刷出同一批变化
- `backend/app/services/sync_service.py`
  - `Signal` 改为按 `id` upsert
  - 同步前读取既有信号集合，作为 `source_update` 的去重基线
- `backend/app/services/query_service.py`
  - 新增剧目详情 `signals`
  - 新增 `GET /api/signals` 的查询与筛选能力
- `backend/app/routers/signals.py`
  - 暴露 `/api/signals`
- `frontend/src/types.ts`
  - 补充 `SignalItem`、`SignalsResponse`
  - `ShowDetailResponse` 增加 `signals`

当前结果：

- 第二次连续 sync 后，`signals` 保持去重，`source_update` 不会重复生成
- 系统已接入首批 3 个 `official_closed` 官方动态源
- `GET /api/shows/{show_id}` 已可同时返回 `events + changes + price_snapshots + signals`
- `GET /api/signals` 已支持按 `show_id / source_type / channel / source_name / match_status / limit` 查询

### 价格快照历史化与票务变化数据库化

本轮把“票务变化”从一次性 payload 比对，推进到了真正可追溯的数据库快照能力。

核心变化：

- `backend/app/services/sync_service.py`
  - `PriceSnapshot` 从“每次同步先清空再重写”改为“每次同步按场次追加一条 `official` 历史快照”
  - 同步前先读取每个 `event_id` 最近一条官方快照，作为票务变化基线
  - `captured_at` 改为记录本次 sync 的实际时间戳，保留秒级精度
- `ingestion/pipeline.py`
  - 把当前变化生成拆成 `build_schedule_changes(...)` 和 `build_ticketing_changes(...)`
  - `schedule` 变化继续基于 `previous_payload.events`
  - `ticketing` 变化改为基于数据库中的上一条官方快照比较 `price` 和 `status`
  - 票务变化继续保持剧目级摘要，不对外暴露 event 级变化接口
- `backend/app/services/query_service.py`
  - `GET /api/shows/{show_id}` 新增 `price_snapshots`
  - 返回最近 `50` 条官方价格快照，按 `captured_at desc + event_id asc` 排序
  - 快照项优先使用 `PriceSnapshot.raw_payload` 补齐场次上下文
- `frontend/src/types.ts`
  - 补充 `PriceSnapshotItem`
  - `ShowDetailResponse` 增加 `price_snapshots`

当前结果：

- `price_snapshots` 成为可累积的官方价格历史表
- 同一份数据连续 sync 时，不会凭空生成新的 `ticketing` 变化
- 剧目详情接口已经具备价格历史读取能力，为下一轮详情页 UI 展示打好了基础

### API 查询主路径切到数据库表

本轮把后端从“主要读取 `SyncRun.payload_json`”推进到“按表查询 `shows / events / changes / sources / sync_runs`”。

核心变化：

- 新增 `backend/app/services/query_service.py`
  - `meta / calendar / shows / show detail / changes` 改为直接查数据库表
  - 继续通过各表的 `raw_payload` 保持前端响应字段兼容
- 删除 `backend/app/services/snapshot_service.py`
  - 不再把它作为 API 主查询服务
- 路由层继续保持原有路径
  - 只替换服务依赖，不改 API 路径和前端类型
- 统计分阶段切换
  - `event_count / show_count / new_event_count / new_show_count / by_source / by_genre` 改为查表
  - `recent_change_count / changed_show_count` 暂时继续从最新成功 sync 的 `payload_json.stats` 兜底

当前结果：

- API 查询主路径已经建立在数据库表之上
- `payload_json` 仍保留，作为迁移期兜底和补充统计来源

### 来源抓取主线切换到 `ingestion/`

本轮把同步链路从“适配旧脚本”推进到“`ingestion` 自有抓取主线”。

核心变化：

- 新增 `ingestion/common.py`
  - 收拢通用请求、清洗、排序和解析辅助函数
  - 定义 `FetchedEvent` 作为来源抓取的标准化输入类型
- 新增 `ingestion/sources/`
  - 拆出 `ncpa.py`
  - 拆出 `bjry.py`
  - 以后新增开放源时，按同样方式继续扩展来源模块
- 新增 `ingestion/pipeline.py`
  - 接管事件富化、变更计算、剧目聚合和 payload 组装
  - 不再依赖 `legacy_adapter`
- 切换 `backend` 同步 runtime
  - `backend/app/services/sync_service.py` 改为直接调用新 pipeline
  - 新同步链路不再导入 `scripts/update_theatre_calendar.py`
- 下调旧脚本定位
  - `scripts/update_theatre_calendar.py` 保留作历史参考
  - 旧静态页面链路不再是本轮开发验收目标

当前结果：

- `ingestion/sources/*` 成为新的官方抓取入口
- `backend -> ingestion.pipeline -> sources/*` 成为新的同步主链路
- 对前端和现有 API 的 payload 结构保持兼容

### V1.1 全栈架构骨架重构

本轮把项目从“单文件静态原型”推进到“可持续迭代的全栈骨架”。

核心变化：

- 新增 `frontend/`
  - 使用 `React + Vite + TypeScript`
  - 建立 `月历 / 想看 / 变化 / 剧目详情` 4 个核心页面骨架
  - 前端开始改为 API 驱动，而不是依赖 Python 字符串拼页面
- 新增 `backend/`
  - 使用 `FastAPI + SQLAlchemy`
  - 建立数据库连接、主数据模型和基础 API
  - 提供 `health / meta / calendar / shows / changes / sync` 等接口
- 新增 `ingestion/`
  - 建立同步任务入口
  - 通过适配层复用旧的 `scripts/update_theatre_calendar.py`
  - 让旧抓取和变化算法可以写入新数据库
- 更新 `README.md`
  - 改为“新全栈链路为主、旧静态链路兜底”的说明方式
  - 补充新的本地运行、同步、前后端启动流程
- 新增产品与战略文档
  - `docs/product-prd.md`
  - `docs/project-strategy.md`
- 新增基础 CI
  - 增加前端构建检查
  - 增加后端基础 smoke test
- 清理旧的 Python 缓存文件跟踪
  - 不再把 `__pycache__` 这类文件纳入正式版本记录

当前结果：

- 新全栈版本已经可以本地跑通
- 旧 GitHub Pages 静态站继续保留，作为线上兜底入口

后续建议查询方式：

- 想看阶段性变化：优先看这个文件
- 想看具体代码差异：使用 `git log --oneline --decorate -10` 和 `git show <commit_id>`
