# Changelog

这个文件记录项目里值得长期回看的阶段性变化。

记录原则：

- 只记高价值变化，不记零碎小改动
- 每次一轮产品、架构或部署变化结束后补一条
- 详细代码差异仍然以 Git commit 历史为准

## 2026-04-13

### v1.6.0 方向重构开始：切到 `Buffer -> Calendar -> Metadata`

这一轮不是继续在旧主线上堆功能，而是正式把产品骨架从“检索 + 票夹 + 变化页并列扩张”切到新的 `Buffer -> Calendar -> Metadata`。

核心变化：

- 文档口径
  - 重写 `README.md`
  - 重写 `docs/current-status.md`
  - 重写 `docs/product-prd.md`
  - 重写 `docs/project-strategy.md`
  - 同步 `docs/production-architecture.md` 与 `docs/deployment-checklist.md`
- 产品叙事
  - `v1.5` 被封存为可部署全栈基线
  - `v1.6` 被定义为方向重构阶段
  - `Buffer / Calendar / Metadata` 成为新的公开骨架
  - `/search / tickets / follow` 被明确降级为过渡承载
- assistant 口径
  - 从“实验性推荐接口”改写为“解析与结构化引擎”的入口
- 已落地能力基础
  - 新增 `auth / me / buffer` 私有 API
  - 落地 `users / buffer_drafts / buffer_draft_rows / user_event_selections`
  - `/follow` 承接注册 / 登录与账户设置
  - `/search` 承接 Buffer draft 创建 / 校对 / 导入
  - `/tickets`、`/calendar`、`/shows/:showId` 开始消费 event 级个人场次
- 邻近元信息
  - 更新根目录 `package.json` 版本与描述
  - 更新后端 API 标题与部署样例
  - 同步 GitHub Actions 生产同步 workflow 的 API 标题
  - 调整前端顶层产品文案，避免继续强化旧叙事

当前结果：

- 仓库主叙事已经从旧的全国骨架主线切到新方向
- 版本、README、状态文档、战略文档、workflow 与 changelog 开始统一
- 登录、草稿、导入和 event selection 基础链路已经能跑通
- 下一阶段的真正优先级被明确成 `Buffer MVP -> Calendar 承接 -> Metadata MVP`

## 2026-04-12

### v1.5.0 可部署全栈基线收口

这一轮把已经做出来的能力真正收成“GitHub 上能看懂、团队接手能运行、后续发布有版本口径”的仓库基线。

核心变化：

- 重写 `README.md`、`docs/current-status.md`、`docs/product-prd.md`、`docs/production-architecture.md`、`docs/deployment-checklist.md`、`docs/project-strategy.md`
- 不再用提交信息里的 `v1.1`、`v1.2` 充当真实版本口径
- 准备用 `CHANGELOG + Git tag + 默认分支最新提交` 管理版本
- 更新根目录 `package.json`、环境样例与忽略规则

当前结果：

- 仓库终于能明确回答“现在跑到哪个版本”
- 文档描述开始和实际代码结构对齐
- GitHub 首页、部署文档和本地开发入口可以按同一口径维护

## 2026-04-09

### 手机端界面雏形与生产部署脚手架

本轮把项目继续推进到“今天可以本地打开真实前端界面，并开始具备正式生产部署脚手架”。

核心变化：

- `frontend/` 推进到 React 手机端界面，并能读取真实数据库数据
- 新增 `.nvmrc`、`.python-version`、生产环境样例和部署脚手架
- 新增 `render.yaml` 与 `.github/workflows/sync-production.yml`
- 用 `Vercel + Render + Neon + GitHub Actions` 取代旧静态发布路径

## 2026-04-09

### 官方动态 Signal 主链落地

本轮把系统从“只看结构化场次和票务摘要”推进到了“场次 + 官方动态 Signal”双主线。

核心变化：

- 新增 `Signal` 表和相关抓取 / 摘要 / 去重逻辑
- 接入国家大剧院、北京人艺、天桥艺术中心官方动态来源
- `GET /api/signals` 与剧目详情 `signals` 返回打通

## 2026-04-09

### 价格快照历史化与票务变化数据库化

本轮把票务变化从一次性 payload 比对推进到了真正可追溯的数据库快照能力。

核心变化：

- `PriceSnapshot` 改成按场次持续累积的官方历史快照
- 票务变化改为基于数据库中的上一条官方快照比较
- 剧目详情接口开始返回价格快照时间序列

## 2026-04-09

### API 查询主路径切到数据库表

本轮把后端从“主要读取 `SyncRun.payload_json`”推进到“按表查询 `shows / events / changes / sources / sync_runs`”。

核心变化：

- 新增 `backend/app/services/query_service.py`
- `meta / calendar / shows / show detail / changes` 改为直接查数据库表
- `payload_json` 保留作迁移期兜底和补充统计来源

## 2026-04-09

### 来源抓取主线切换到 `ingestion/`

本轮把同步链路从“适配旧脚本”推进到“`ingestion` 自有抓取主线”。

核心变化：

- 新增 `ingestion/common.py`、`ingestion/sources/`、`ingestion/pipeline.py`
- 同步 runtime 切到 `backend -> ingestion.pipeline -> sources/*`
- 旧静态脚本降级为历史参考

## 2026-04-09

### V1.1 全栈架构骨架重构

本轮把项目从“单文件静态原型”推进到“可持续迭代的全栈骨架”。

核心变化：

- 新增 `frontend/`、`backend/`、`ingestion/`
- 建立 API 驱动前端、数据库模型和同步入口
- 新增产品与战略文档
- 增加基础 CI 与本地运行流程
