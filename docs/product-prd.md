# Drama-Calender 产品文档

## 1. 产品定义

Drama-Calender 是一个面向剧迷的个人 Agent 应用。

它不再把自己定义成“继续扩张中的全国检索工具”，而是一个把杂乱排期信息洗成可判断草稿、把确认安排落进安静日历、再把长期选择沉淀成个人观剧档案的系统。

当前产品骨架统一为：

- `Buffer`
- `Calendar`
- `Metadata`
- `Show Detail`
- `Changes`

## 2. 核心工作流

### Buffer

Buffer 负责：

- 接收排期文本、截图、图片或手工整理内容
- 把非结构化信息转成结构化草稿
- 让用户围绕演员、卡司、场次做快速比较
- 在确认后把结果导入状态层和日历

### Calendar

Calendar 负责：

- 承接已经确认的安排
- 区分 `已买` 和 `想看未买`
- 以周 / 月视图整理现实生活里的时间
- 用低打扰方式呈现临近演出提醒

### Metadata

Metadata 负责：

- 累计观看场次
- 累计票务支出
- 累计剧场时长
- 演员 / 厂牌 / 剧场频率分布
- 观剧热力图和长期偏好痕迹

## 3. 当前核心用户问题

当前产品主要解决这些问题：

- 排期信息来源杂乱，靠手工整理成本太高
- 场次、卡司、票价、状态与变化需要来回切换比较
- 已买、想看、已看和长期偏好没有被串成一条完整链路
- 真正有价值的变化和长期沉淀都容易被临时信息淹没

## 4. 设计原则

- 先把输入整理好，再谈覆盖面
- 先把判断成本降下来，再谈功能丰富度
- 页面帮助用户决定，不制造 FOMO
- 已确认安排要安静，未确认信息要克制
- 视觉可以更强，但不能牺牲信息层级
- agent 应该是幕后解析引擎，而不是啰嗦前台

## 5. 当前信息架构

### Buffer

这是新的产品第一入口。

当前代码中的过渡映射：

- `/search` 暂时承担 Buffer 的外壳
- 当前仍主要基于结构化场次做月份检索与筛选
- 登录后已经接上 draft 创建、校对和导入基础链路
- 后续会逐步接入输入解析、草稿确认和决策矩阵

### Calendar

当前主入口是 `/calendar`。

主要职责：

- 让用户快速看今天和最近安排
- 登录后切到个人 event 月历承接
- 承接已买与想看未买的日期分布
- 提供变化提醒位
- 作为现实执行界面，而不是新的发现页

### Metadata

这是 `v1.6` 之后必须补齐的独立层。

当前过渡映射：

- `/tickets` 暂承部分状态与沉淀碎片
- `/follow` 暂承关注与偏好碎片
- 当前已经有 event selection 基础链路，但还没有真正的 Metadata 首页
- 当前还没有真正的 `/metadata` 页面

### `/shows/:showId`

单剧详情页继续保留。

主要职责：

- 看未来场次
- 看多平台票务
- 看变化时间线
- 看价格快照
- 看来源动态与补充上下文

### `/changes`

变化中心继续保留。

主要职责：

- 把真正影响判断的变化放前面
- 不展示无意义的全量动态流
- 继续承担 Calendar 的辅助阅读入口

## 6. 当前后端能力要求

### 核心接口

当前不改接口路径，仍以这些 API 为主：

- `GET /api/health`
- `GET /api/meta`
- `GET /api/calendar`
- `GET /api/shows`
- `GET /api/shows/{show_id}`
- `GET /api/changes`
- `GET /api/signals`
- `POST /api/sync/run`
- `POST /api/assistant/query`

### 当前已落地的私有能力基础

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/buffer/drafts`
- `GET /api/buffer/drafts/{draft_id}`
- `PATCH /api/buffer/drafts/{draft_id}`
- `POST /api/buffer/drafts/{draft_id}/import`
- `PATCH /api/me/settings`
- `GET /api/me/event-selections`
- `PATCH /api/me/event-selections/{selection_id}`

### 核心数据要求

- 所有页面继续优先消费 API，而不是直接读本地文件
- 主场次与平台票务继续分层建模
- 变化要能回溯，而不是一次性覆盖
- 来源动态要和剧目建立可追踪关系
- assistant 的产品职责转向 parser / normalizer，但本轮暂不改接口形状
- 用户、draft、导入和 event selection 已经落地为私有基础设施，但还不是最终产品形态

## 7. 当前 `v1.6` 的完成定义

如果要把当前阶段称为 `v1.6`，至少要满足：

- 产品主叙事统一切到 `Buffer -> Calendar -> Metadata`
- README、PRD、状态文档、战略文档、changelog 口径一致
- `/search / tickets / follow` 被明确描述为过渡承载
- Calendar、详情页、变化页仍能准确描述当前可运行代码
- 文档不再否认已经落地的 auth / draft / import / event selection 基础链路
- assistant 被重新定义为幕后解析与结构化能力，而不是前台推荐入口

## 8. 当前明确不做

- 不在这一轮直接改路由到 `/buffer` 或 `/metadata`
- 不在这一轮直接改 assistant 协议
- 不在这一轮补独立 `/buffer` 页面、图片 OCR、多草稿管理和最终形态决策矩阵 UI
- 不把全国来源扩张继续当成最近阶段的唯一主线
- 不把现有 `/search / tickets / follow` 误写成最终产品形态

## 9. 下一步优先级

1. 做 Buffer MVP，先支持输入解析、结构化草稿和确认导入
2. 做演员 / 卡司 x 场次的可视化决策矩阵
3. 做 Metadata MVP，先补长期沉淀的核心看板
4. 在新骨架稳定后，再继续做平台 connector、票务深度和更多来源
