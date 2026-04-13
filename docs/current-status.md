# Drama-Calender 当前阶段状态板

## 当前产品目标

把 Drama-Calender 收束成一个面向剧迷的个人 Agent 应用，用 `Buffer -> Calendar -> Metadata` 串起输入、落地与沉淀，而不是继续把它写成“全国检索能力持续扩张中的演出工具”。

## 当前落地目标

`v1.6` 的第一目标不是多做一个页面，而是统一方向：

- 文档、版本号、GitHub 展示口径一致
- `Buffer / Calendar / Metadata` 的分工一致
- 当前代码中的 `/search / tickets / follow` 被明确标记为过渡承载
- connector 扩张降级为支持性工程建设

## 当前仓库基线

- GitHub 当前发布基线：`v1.6.0`
- 当前默认展示分支：`master`
- 当前开发主线：`v1.6 Buffer MVP / 方向重构收口`

## 当前稳定能力口径

更准确的状态是：

- `v1.5` 已经完成“可部署全栈基线”
- 当前代码仍主要运行在 `/calendar / search / tickets / follow / changes / shows/:showId`
- 但最近阶段的主任务已经不是继续强化“全国 Search 骨架”
- 当前对外稳定能力应描述为：`v1.5 基线仍可运行 + v1.6 方向重构开始`

## 当前已落地的私有能力基础

这批能力已经进入代码与测试，不再属于“只有方向没有落地”的阶段：

- 认证基础
  `POST /api/auth/register`、`POST /api/auth/login`、`GET /api/auth/me`
- Buffer draft
  `POST /api/buffer/drafts`、`GET /api/buffer/drafts/{draft_id}`、`PATCH /api/buffer/drafts/{draft_id}`、`POST /api/buffer/drafts/{draft_id}/import`
- 账户与个人场次
  `PATCH /api/me/settings`、`GET /api/me/event-selections`、`PATCH /api/me/event-selections/{selection_id}`
- 前端落点
  `/follow` 承接登录与设置，`/search` 承接 draft 创建 / 校对 / 导入，`/calendar`、`/tickets`、`/shows/:showId` 已开始读取 event 级个人场次

## 当前正在收口

`v1.6 Buffer MVP / 方向重构收口`

这一轮主任务是把仓库叙事从旧主线切到新骨架：

- 把 Search 从“全国骨架检索页”降级为 `Buffer` 的过渡外壳
- 把 Calendar 固定为安静的现实落脚点
- 把 Metadata 明确成下一阶段必须补齐的数据沉淀层
- 把 assistant 从“实验性推荐接口”改写为幕后解析与结构化能力

## 本轮成功标准

- `README.md`、`docs/current-status.md`、`docs/product-prd.md`、`docs/project-strategy.md` 统一使用 `Buffer -> Calendar -> Metadata`
- 文档不再把 `1.5 Search 全国数据源骨架` 写成当前主线
- 文档明确说明 `/search / tickets / follow` 只是过渡承载，而不是最终信息架构
- `v1.6` 的阶段口径在 README、状态文档和 changelog 中保持一致
- 文档明确承认 auth / draft / import / event selection 这条基础链路已经落地
- 顶层产品文案不再强化“北京演出日历 / 全国检索扩张”旧叙事

## 本轮不做

- 不直接把 `/search` 改名成 `/buffer`
- 不直接新增 `/metadata` 页面
- 不改 assistant 的接口路径或响应结构
- 不在这一轮吃下“文本 / 图片解析 + 决策矩阵 + 导入确认”的全部实现
- 不继续把全国来源扩张写成最近阶段的产品北极星

## 下一步候选

1. 做 Buffer MVP，先支持排期文本输入、结构化结果和确认导入
2. 做“演员 / 卡司 x 场次”的可视化决策矩阵
3. 补 Metadata MVP，先从 `Total Log / Cash Flow / Time Spent / Heatmap` 起步
4. 在新骨架稳定后，再继续做平台 connector 与票务深度

## 人工验收入口

- `/calendar`
- `/search`
- `/tickets`
- `/follow`
- `/changes`
- `/shows/:showId`

登录后重点验收：

- `/follow` 的注册 / 登录 / 账户设置
- `/search` 的 Buffer draft 创建 / 保存 / 导入
- `/tickets` 的 event 级 `watch / bought / seen` 分组
- `/shows/:showId` 的 event 级状态升级

本地默认地址：

- `http://127.0.0.1:4173/calendar`
- `http://127.0.0.1:4173/search`
- `http://127.0.0.1:4173/tickets`
- `http://127.0.0.1:4173/follow`
- `http://127.0.0.1:4173/changes`

## 自动化验收证据

前端：

- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npx playwright test tests/smoke/home-page.smoke.spec.ts tests/smoke/calendar-page.smoke.spec.ts tests/smoke/search-preview.smoke.spec.ts tests/smoke/tickets-page.smoke.spec.ts --project=chromium --reporter=line`

后端：

- `python -m unittest discover -s backend/tests -p "test_*.py" -v`

## 当前风险 / 阻塞

- 现有代码已经跑通登录、draft、导入和 event selection 基础链路，但 `/search` 仍是过渡壳，还不是最终的 Buffer 页面
- Metadata 还是规划中的独立层，当前仅有碎片化状态和统计承载
- assistant 的产品定位已经改变，但接口和实现还没完成真正重构
- connector 与来源深度仍然重要，但最近阶段如果继续把它写成唯一主线，会再次冲散方向
