# 北京观剧决策台

这是一个面向北京音乐剧和话剧爱好者的手机端 `PWA` 原型。它会抓取两个官方来源的公开演出信息，并生成一个适合手机浏览的“观剧决策台”：

- 国家大剧院的戏剧与音乐剧
- 北京人民艺术剧院的在演和即将上演剧目

当前 `v1` 的最小闭环是：

- 在完整月历里发现剧目
- 把感兴趣的剧目加入“想看”
- 在“最近变化”里盯排期和票务变化

## 生成结果

运行脚本后会更新这些文件：

- `output/index.html`
- `output/styles.css`
- `output/app.js`
- `output/shows.json`
- `output/manifest.webmanifest`
- `output/sw.js`
- `output/icon.svg`
- `output/icon-maskable.svg`
- `output/beijing_theatre_calendar.ics`
- `output/summary.md`

## 本地运行

默认使用 `C:\Users\giant\anaconda3` 的 `base` 环境。若你刚完成 Conda 环境修复，请先关闭并重新打开 PowerShell。

```powershell
conda activate base
python .\scripts\update_theatre_calendar.py
```

如果你想用指定日期重跑：

```powershell
conda activate base
python .\scripts\update_theatre_calendar.py --today 2026-04-08
```

如果当前终端暂时还不能正常 `conda activate`，可以先用下面任一兜底命令继续生成输出：

```powershell
conda run -p C:\Users\giant\anaconda3 python .\scripts\update_theatre_calendar.py --today 2026-04-08
```

```powershell
C:\Users\giant\anaconda3\python.exe .\scripts\update_theatre_calendar.py --today 2026-04-08
```

## 预览手机端页面

为了让 `PWA`、本地存储和 `service worker` 正常工作，建议通过静态服务器预览，而不是直接双击 `html` 文件。

如果你已经在用 VS Code / Cursor 的 Live Server，直接打开：

- `output/index.html`

如果你想用 Python 自带静态服务器：

```powershell
conda activate base
python -m http.server 8000
```

然后访问：

- `http://127.0.0.1:8000/output/index.html`

## 页面说明

- `月历`：默认首页，按月份和来源浏览排期，点击某一天看当日演出。
- `我的想看`：用浏览器本地存储保存你标记过的剧目。
- `最近变化`：展示剧目级的排期变化和票务变化。
- `剧目详情页`：展示完整场次、票价、状态、卡司摘要和官方链接。

## 线上部署

仓库里已经带了 GitHub Pages 工作流：

- `.github/workflows/deploy-pages.yml`

它会在以下时机重新生成输出并部署 `output/` 目录：

- 手动触发
- 每天定时触发
- 推送到 `main` 或 `master`

只要这个仓库连到 GitHub 并启用 Pages，就可以得到一个可直接在手机上打开的线上网址。

## 数据说明

- 国家大剧院数据来自官方检索页和官方票务详情接口。
- 北京人艺数据来自官网公开剧目接口。
- 如遇临时加场、调场、停售，请以对应官网详情页为准。
- 卡司信息目前是自动提取的辅助字段，存在缺失或不完整的可能。
