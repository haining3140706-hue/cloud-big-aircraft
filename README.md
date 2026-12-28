# 云上大飞机 · 微信小程序

上海《大飞机》杂志社「云上大飞机」微信小程序源码：数字报刊、科普图书、航空影像、AI 航空知识问答，以及会员与试读权益。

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
```

## 运行方式

**方式一：微信开发者工具 / WorkBuddy 小程序预览（推荐）**

1. 在 WorkBuddy 中打开本项目目录即可预览；
2. 或用微信开发者工具导入本目录，AppID 见 `project.config.json`（`wx82ddc0c598c90c3e`）。
3. 首次拉取后执行 `npm install` 还原 `node_modules`（`package-lock.json` 已锁定版本）。

**注意**：这是微信小程序，不是网页。**不能直接部署到 GitHub Pages 用浏览器打开**——WXML/WXSS 需要小程序运行时，`wx.*` 接口（登录、路由、字体等）在浏览器中不存在。GitHub 在这里只承担源码托管。

## 数据依赖

数据库表（`magazines` / `books` / `videos` / `kb_documents` / `qa_history`）与云服务实例不随源码分发，连接信息在 `utils/cloud.js` 中配置（应用 ID `wbapp_UbnLFNA23t5osH4fF4O1tp`）。

## 已实现 / 待建

- 已实现：五个栏目与详情、阅读器、试读边界与解锁弹层、检索、AI 问答（检索式回答、来源展示、AI 生成标识）、四态权益展示
- 待建：微信登录后的真实订单与支付、全文检索、大模型生成接入、分享与订阅消息、阅读进度
