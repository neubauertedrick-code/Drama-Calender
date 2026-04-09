# Changelog

这个文件用来记录项目里“值得以后回头查”的阶段性变化。

记录原则：

- 只记高价值变化，不记零碎小改动
- 每次一轮功能、架构或部署变化结束后补一条
- 详细代码差异仍然以 Git commit 历史为准

## 2026-04-09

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
