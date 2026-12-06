# 🐾 爪友圈 (PawCircle) — 全栈同城宠物兴趣社区 (前端 7 大模块 + Python REST API + SQLite)

以宠物为第一社交身份的同城治愈系兴趣社区全栈可运行工程。所有操作（发帖、点赞、二级评论、30 秒新建宠物名片、双身份切换、约个遛弯收发闭环、同城活动报名、发起/加入遛宠组队、IM 私聊/群聊、遛宠足迹打卡、拉黑/举报/注销）均实时写入本地 SQLite 数据库（`data/zhuayouquan.db`），刷新页面或重启服务数据永久保留。

## 一键运行

```bash
cd /Users/yangzhou/.gemini/antigravity/scratch/zhuayouquan
./start.sh
```
或直接双击 `启动爪友圈预览.command`，在浏览器打开：`http://127.0.0.1:8098`

- 点击页面右上角 **「🟢 SQLite 已持久化」** 胶囊，可随时打开 **SQLite 实时表统计看板** 或一键重置初始种子数据。

## 核心架构与文件说明

| 文件 | 职责说明 |
| :--- | :--- |
| `database.py` | SQLite 数据库引擎（WAL 并发模式），自动创建 PRD 核心 5 表（`users` / `pets` / `posts` / `walk_teams` / `messages`）及关联表；内置服务端 **200m–500m 坐标模糊偏移脱敏算法** 与 **内容安全敏感词审核** |
| `app.py` | 零外部 pip 依赖的多线程 HTTP + RESTful JSON API 服务（`ThreadingHTTPServer`），同源托管前端静态资源与 `/api/*` 全套接口 |
| `data/zhuayouquan.db` | 自动生成的 SQLite 持久化数据库文件 |
| `js/apiClient.js` | 前端 REST API 通信与乐观更新同步层 |
| `js/homeView.js` ~ `js/profileView.js` | 全 7 大前端业务模块与 Canvas 高清相亲卡导出引擎 |

## 核心 REST API 一览

- `GET  /api/health` — 服务与 SQLite 表行数健康检查
- `GET  /api/bootstrap` — 拉取全站初始化持久化状态（自动脱敏附近坐标）
- `PUT  /api/me/preferences` — 持久化切换当前出场宠物、同城城市与隐私开关
- `POST /api/pets` & `POST /api/pets/:id/follow` — 30 秒建档新增宠物 / 关注取关
- `POST /api/posts` — 发布动态（含服务端内容安全拦截，违规返回 HTTP 422）
- `POST /api/posts/:id/like|collect|share|comments` — 点赞、收藏、转发、一级与二级回复评论
- `POST /api/walk-invites` & `POST /api/messages/:id/walk-decision` — 发起约遛卡片与接受/婉拒闭环
- `POST /api/conversations/:id/messages|read` — IM 私聊与群聊（文字/萌照/定位）
- `POST /api/events/:id/signup` / `POST /api/groups/:id/join` / `POST /api/walk-teams` — 活动报名、入群、组队发起与入队审核
- `POST /api/walk-records` — 遛宠足迹打卡
- `POST /api/blacklist` / `DELETE /api/blacklist/:uid` / `POST /api/reports` / `POST /api/account/delete` — 合规拉黑、举报与注销链路
- `POST /api/admin/reset-demo` — 一键重置演示种子库
