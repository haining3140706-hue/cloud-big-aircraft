# 云上大飞机 · 微信小程序

上海《大飞机》杂志社「云上大飞机」微信小程序源码：数字报刊、科普图书、航空影像、AI 航空知识问答，以及会员与试读权益。

## 在线体验（H5 网页版）

浏览器直接打开：<https://haining3140706-hue.github.io/cloud-big-aircraft/>

`docs/` 目录是按小程序源码 1:1 复刻的 H5 单页应用（宿于 GitHub Pages），11 个页面、底部 TabBar、试读/解锁弹层、模拟播放器、搜索与 AI 问答均可交互，视觉与小程序一致。与小程序端的三处差异：

1. 无微信授权登录：「微信登录」为演示态，会话存在浏览器 localStorage；
2. 支付仍为模拟流程（同小程序），解锁记录存本地；
3. AI 问答不接大模型：本地知识库检索后直接给出带出处编号的摘录回答。

## 技术形态

- 原生微信小程序（WXML / WXSS / JS，无框架）
- 数据与登录走 WorkBuddy 云服务小程序 SDK（`@tencent-ai/workbuddy-cloud-sdk`），云端为 PostgreSQL
- 封面与海报已打包在 `images/` 内，不依赖外部图床

## 目录结构

```
app.js / app.json / app.wxss        全局入口、路由与样式变量
pages/                              11 个页面
  home/                             首页（Banner、最新期刊、精选图书、影像精选、AI 入口）
  press/                            数字报刊（期刊封面网格）
  books/                            科普图书
  videos/                           航空影像
  profile/                          个人中心（会员、已购、提问记录、订单）
  ai-chat/                          AI 航空知识问答
  magazine-detail/                  期刊详情（目录）
  book-detail/                      图书详情（章节目录）
  video-detail/                     影像详情（播放、分集、相关推荐）
  search/                           搜索
  reader/                           阅读器（期刊按目录、图书按章节；含 content.js 演示正文）
components/paywall/                 付费解锁弹层
utils/
  cloud.js                          云服务客户端配置
  access.js                         四态权益（免费/试读/会员/仅展示）与封面地址映射
  unlock.js                         本地解锁记录
  workbuddy-cloud-diagnostics.js    云服务诊断
images/covers, images/posters       封面与海报（已压缩）
docs/                               H5 网页版（GitHub Pages 发布目录）：index.html + assets/ + images/
```

## H5 网页版（docs/）

- `docs/index.html` 外壳：手机框、模拟导航栏、底部 TabBar、浮层容器
- `docs/assets/data.js` 内嵌演示数据（期刊/图书/影像/知识库/阅读器正文，来自云数据库种子数据）
- `docs/assets/style.css` 由小程序 WXSS 自动转换（rpx 换算为自适应单位，按路由作用域隔离）
- `docs/assets/app.js` hash 路由与 11 个页面逻辑（`#/home`、`#/press`、`#/magazine/1`、`#/reader/magazine/1/0` 等）
- `docs/assets/fonts/SourceHanSansSC-Regular.woff2` 思源黑体子集（与小程序同款，约 1.25MB，本地托管、`preload` + `font-display: swap`，字体栈 `SourceHanSansSC → PingFang SC → HarmonyOS Sans SC → MiSans → Noto Sans SC → Microsoft YaHei`；价格/期号/时长等数字启用等宽数字 `tnum`）

## 运行方式

**方式一：微信开发者工具 / WorkBuddy 小程序预览（推荐）**

1. 在 WorkBuddy 中打开本项目目录即可预览；
2. 或用微信开发者工具导入本目录，AppID 见 `project.config.json`（`wx82ddc0c598c90c3e`）。
3. 首次拉取后执行 `npm install` 还原 `node_modules`（`package-lock.json` 已锁定版本）。

**注意**：这是微信小程序源码，**小程序本体不能直接部署到 GitHub Pages**——WXML/WXSS 需要小程序运行时，`wx.*` 接口（登录、路由、字体等）在浏览器中不存在。要在浏览器里打开请用上面的 H5 网页版（`docs/`）。

## 数据依赖

数据库表（`magazines` / `books` / `videos` / `kb_documents` / `qa_history`）与云服务实例不随源码分发，连接信息在 `utils/cloud.js` 中配置（应用 ID `wbapp_UbnLFNA23t5osH4fF4O1tp`）。

## 已实现 / 待建

- 已实现：五个栏目与详情、阅读器、试读边界与解锁弹层、检索、AI 问答（检索式回答、来源展示、AI 生成标识）、四态权益展示
- 待建：微信登录后的真实订单与支付、全文检索、大模型生成接入、分享与订阅消息、阅读进度
