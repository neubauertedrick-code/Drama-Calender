# Drama-Calender 当前状态

## 版本口径

- 当前运行基线：`v1.5.0`
- 当前仓库定位：可部署、可同步、可验收的北京观演个人工具
- 当前默认展示分支：`master`
- 当前版本记录方式：`CHANGELOG.md` + Git tag
- 当前 GitHub Release：尚未建立，需后续补齐

## v1.5 已进入主线的内容

- 首页剧历完成从普通列表到个人日历工作台的升级
- 找场次页已经具备月历检索、关键词收口和筛选抽屉
- 票夹页已经独立成立，不再混在关注页里
- 个人中心承接状态管理、关注演员、偏好设置和主题切换
- 详情页已经能同时展示场次、平台票务、变化、价格快照和来源动态
- 后端已经暴露 `meta / calendar / shows / show detail / changes / signals / sync / assistant`
- 数据模型已经覆盖 `ticketing_offers` 与 `price_snapshots`
- 生产架构已经固定到 `Vercel + Render + Neon + GitHub Actions`

## 当前线上与部署口径

- 前端：`frontend/`
- API：`backend/`
- 同步：`ingestion/`
- 生产同步频率：每 4 小时一次
- 当前本地默认数据库：`backend/dev.db`
- 当前生产数据库目标：Neon Postgres

## 当前还没完成的部分

- 大麦、猫眼还没有进入正式 connector 主线
- assistant 还没有前台入口，只是后端实验接口
- 个人状态与偏好暂时仍是浏览器本地存储
- GitHub Release 与 tag 流程还没有形成固定习惯
- 远端默认分支展示此前还停在旧提交，需要用当前基线重新推送覆盖

## 当前建议的仓库管理动作

1. 用 `v1.5.0` 统一 README、状态文档和 changelog 口径。
2. 把临时目录、测试产物和本地缓存加入 `.gitignore`。
3. 提交当前 1.5 代码与文档基线。
4. 推送到远端 `master`，确保 GitHub 首页显示的是当前版本。
5. 补一个 `v1.5.0` tag，避免以后再靠提交信息猜版本。

## 当前推荐验收

### 前端

```powershell
cd .\frontend
npm run check
```

### 后端

```powershell
python -m unittest backend.tests.test_search_filters -v
```

### 手动验收入口

- `/calendar`
- `/search`
- `/tickets`
- `/follow`
- `/changes`
- `/shows/:showId`
- `/preview/home`
- `/preview/search`

## 下一阶段建议

当前最值得进入 `v1.6` 的，不是继续堆页面，而是：

- 接入票务平台 connector
- 把 assistant 能力接到真实交互入口
- 固定 GitHub tag / release / changelog 流程
- 建立更稳定的线上验收地址与 smoke 验收节奏
