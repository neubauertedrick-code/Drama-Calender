# Drama-Calender 当前阶段状态板

## 当前产品目标

做成一个低焦虑、节省时间精力的个人实时剧历产品，而不是票务商城或内容平台首页。

## 当前落地目标

网站 / PWA 优先。
先把可上线、可分享、可在手机上稳定使用的 Web 产品做稳，再决定 Android 安装壳的推进节奏。

## 当前仓库基线

- GitHub 当前发布基线：`v1.5.0`
- 当前默认展示分支：`master`
- 当前开发主线：`1.5 Search 全国数据源骨架`

## 当前稳定能力口径

更准确的状态是：

- `1.4 检索与票夹` 已经完成一轮前端专项联调与后端文本筛选接通
- 但真实联调和全国数据源骨架还没有收口成稳定基线
- 因此当前对外稳定能力更接近：`1.4 收口中 + 1.5 骨架开发中`

## 当前正在开发

`1.5 Search 全国数据源骨架`

这一轮主任务是把 `/search` 从“北京隐式默认”升级成“全国骨架可检索入口”：

- ingestion 增加全国来源种子与 connector 元数据
- 后端 `/api/meta`、`/api/calendar`、`/api/shows` 接入 `city`
- 前端 Search 新增 `城市` 一级筛选
- `/preview/search` 升级成全国骨架稳定预览

## 本轮成功标准

- `docs/current-status.md` 能一眼说明我们已经切到 `1.5`
- ingestion 不再把非北京来源默认写成 `city=北京`
- `/api/meta` 返回 `cities`
- `/api/calendar?city=...` 与 `/api/shows?city=...` 可工作
- `/search` 筛选抽屉出现 `城市`
- `/preview/search` 能稳定演示全国骨架，不再只停留在北京样本

## 本轮不做

- 不把首页 `/calendar` 改成全国发现页
- 不在这一轮吃下“全国所有剧院官网接入”
- 不并行扩首页、票夹、Android 原生壳多个主线
- 不把 `1.5` 误写成“全国数据已完整接通”

## 下一步候选

1. 接入第一批真实全国平台 connector，优先大麦 / 猫眼
2. 补上海 / 广州 / 深圳官网 connector 的真实抓取实现
3. 为全国来源建立更清晰的同步监控与 connector 级运行面板

## 人工验收入口

- `/calendar`
- `/search`
- `/tickets`
- `/preview/search`

本地默认地址：

- `http://127.0.0.1:4173/calendar`
- `http://127.0.0.1:4173/search`
- `http://127.0.0.1:4173/tickets`
- `http://127.0.0.1:4173/preview/search`

## 自动化验收证据

前端：

- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npx playwright test tests/smoke/home-page.smoke.spec.ts tests/smoke/calendar-page.smoke.spec.ts tests/smoke/search-preview.smoke.spec.ts tests/smoke/tickets-page.smoke.spec.ts --project=chromium --reporter=line`

后端：

- `python -m unittest backend.tests.test_search_filters -v`

## 当前风险 / 阻塞

- 全国来源这一版先是“骨架 + 元数据 + city 筛选链路”，还不是全量真实抓取
- 真实联调仍需要前后端同时启动，否则 `/search` 和 `/calendar` 容易误判成前端问题
- 仓库里还有其他未收口改动，本轮要继续避免并行扩散
