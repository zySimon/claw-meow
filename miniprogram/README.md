# 🐾 爪友圈 — 原生微信小程序完整工程 (`miniprogram/`)

本目录为标准微信原生小程序工程（WXML + WXSS + JS + WXS + 自定义爪印 TabBar），可直接导入 **微信开发者工具** 编译运行与真机扫码预览。

## 30 秒导入微信开发者工具运行步骤

1. 下载并打开官方 **[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)**（使用个人微信扫码登录即可）。
2. 点击 **「导入项目」**：
   - **项目目录**：选择 `/Users/yangzhou/.gemini/antigravity/scratch/zhuayouquan/miniprogram`
   - **AppID**：直接点击右侧 **「测试号」**（或使用默认 `touristappid`）
   - **后端服务**：选 **「不使用云服务」**
3. 点击 **「导入」**，即可直接看到完整渲染的 **爪友圈** 小程序！

## 双模持久化机制（本地 SQLite 联调 + 真机离线无感兜底）

- **联调模式（默认自动连接）**：工程已预先在 `project.config.json` 中设置 `"urlCheck": false`（免去手动勾选“不校验合法域名”），只要上级目录的 Python + SQLite 服务在运行（`http://127.0.0.1:8098`），小程序内所有发帖、评论、建档、约遛、入队、IM 聊天均实时落盘至 SQLite（与 Web 版共享同一数据库！）。
- **真机/独立离线模式**：若在手机 4G/5G 真机预览或未启动 Python 服务，小程序自动无感切换至 `wx.Storage` 本地持久化存储（内置完整种子数据），绝不白屏或报错。

## 目录与全 7 大 PRD 模块映射

- `app.json` / `app.js` / `app.wxss`：全局路由、双身份状态中心与视觉规范（`rpx` 响应式）
- `custom-tab-bar/`：**自定义底部五栏导航（含居中凸起 `#FF7A3D` 活力暖橙肉垫爪印发布键 + 未读红点）**
- `pages/home/`：**模块 1 · 首页社区**（关注/推荐/热门、城市定位切换、全局搜索、双身份切换、多图预览 `wx.previewImage`、短视频卡片、二级回复评论、原生好友分享 `onShareAppMessage`）
- `pages/nearby/`：**模块 2 · 附近宠友**（微信原生 `<map>` 腾讯地图组件 + 宠物头像 `markers` + `200m–500m` 隐私守护圈 `circles` + 列表双向滚动联动 + 一键约遛抽屉）
- `pages/pet-profile/`：**模块 3 · 宠物档案 & 相亲交友卡**（疫苗认证角标、动态/相册双 Tab、微信原生 `<canvas type="2d">` 绘制高清海报并调用 `wx.saveImageToPhotosAlbum` 保存手机相册）
- `pages/events/`：**模块 4 · 活动社群 & 遛宠组队**（同城活动报名、兴趣小组入群、原生 `<map polyline>` 天鹅湖环湖遛狗路线详情页 + 头像墙 + 申请入队/审核通过/进群聊 + 发起新组队）
- `pages/messages/` & `pages/chat/`：**模块 5 · 消息中心 & 全功能 IM 聊天室**（四大浅杏橘圆底聚合通知、`wx.requestSubscribeMessage` 订阅提醒、文字 / `wx.chooseMedia` 发图 / 草坪定位 / 约遛卡片接受或婉拒）
- `pages/publish/`：**模块 6 · 内容发布**（`wx.chooseMedia` 最多 9 图或 60s 短视频、关联出镜宠物、话题、LBS 选点、内容安全敏感词双重拦截）
- `pages/profile/`：**模块 7 · 我的与设置**（暖橙渐变主页、多宠切换与 30 秒极速建档、我的活动、遛宠足迹打卡、隐私开关、黑名单管理、实名举报工单与注销账号二次确认合规链路）
