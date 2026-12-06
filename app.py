#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
爪友圈 (PawCircle) — 全栈 HTTP 服务与 RESTful API 路由引擎
静态资源 + SQLite 持久化 API 一体化服务（零第三方 pip 依赖，标准库即开即用）
默认监听: http://localhost:8090
"""

import json
import mimetypes
import os
import re
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

import database as db

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PORT = int(os.environ.get("PORT", "8098"))
CURRENT_USER_ID = "u_me"


class ZhuaYouQuanHandler(BaseHTTPRequestHandler):
    server_version = "PawCircleServer/1.0"

    def log_message(self, fmt, *args):
        # 仅打印错误或关键异常，保持终端整洁
        pass

    def _send_json(self, payload: dict, status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw.strip() else {}

    def _serve_static(self, rel_path: str) -> None:
        clean = unquote(rel_path).lstrip("/")
        if not clean:
            clean = "index.html"
        full_path = os.path.realpath(os.path.join(BASE_DIR, clean))
        # 安全保护：禁止读取项目目录外或数据库/源码敏感后端文件
        if not full_path.startswith(os.path.realpath(BASE_DIR)):
            self.send_error(403, "Forbidden")
            return
        if os.path.basename(full_path) in ("database.py", "app.py") or "/data/" in full_path:
            self.send_error(403, "Forbidden")
            return
        if os.path.isdir(full_path):
            full_path = os.path.join(full_path, "index.html")
        if not os.path.isfile(full_path):
            self.send_error(404, "Not Found")
            return

        ctype, _ = mimetypes.guess_type(full_path)
        if full_path.endswith(".js"):
            ctype = "application/javascript; charset=utf-8"
        elif full_path.endswith(".css"):
            ctype = "text/css; charset=utf-8"
        elif full_path.endswith(".html"):
            ctype = "text/html; charset=utf-8"

        with open(full_path, "rb") as f:
            data = f.read()

        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    # ---------------- HTTP 动词分发 ----------------

    def do_OPTIONS(self):
        self._send_json({"ok": True})

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if not path.startswith("/api/"):
            self._serve_static(path)
            return

        try:
            if path == "/api/health":
                self._send_json({"ok": True, "stats": db.get_db_stats()})
                return

            if path == "/api/bootstrap":
                data = db.fetch_bootstrap(CURRENT_USER_ID)
                self._send_json({"ok": True, "data": data})
                return

            if path == "/api/nearby/pets":
                boot = db.fetch_bootstrap(CURRENT_USER_ID)
                nearby = [
                    p for p in boot["pets"]
                    if p["user_id"] != CURRENT_USER_ID and p.get("fuzzyDistanceM", 0) > 0
                ]
                self._send_json({"ok": True, "pets": nearby})
                return

            self._send_json({"ok": False, "error": f"Unknown API endpoint: {path}"}, 404)
        except Exception as exc:
            traceback.print_exc()
            self._send_json({"ok": False, "error": str(exc)}, 500)

    def do_PUT(self):
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            body = self._read_json_body()
            if path == "/api/me/preferences":
                db.update_preferences(CURRENT_USER_ID, body)
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return
            self._send_json({"ok": False, "error": f"Unknown PUT endpoint: {path}"}, 404)
        except Exception as exc:
            traceback.print_exc()
            self._send_json({"ok": False, "error": str(exc)}, 500)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            m = re.match(r"^/api/blacklist/([^/]+)$", path)
            if m:
                blocked_uid = unquote(m.group(1))
                db.remove_blacklist_entry(CURRENT_USER_ID, blocked_uid)
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return
            self._send_json({"ok": False, "error": f"Unknown DELETE endpoint: {path}"}, 404)
        except Exception as exc:
            traceback.print_exc()
            self._send_json({"ok": False, "error": str(exc)}, 500)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            body = self._read_json_body()

            # 1. 新建宠物档案（30秒极速建档）
            if path == "/api/pets":
                res = db.create_pet(CURRENT_USER_ID, body)
                self._send_json({"ok": True, "pet": res, "dbStats": db.get_db_stats()}, 201)
                return

            # 2. 关注 / 取消关注宠物
            m = re.match(r"^/api/pets/([^/]+)/follow$", path)
            if m:
                followed = db.toggle_follow_pet(CURRENT_USER_ID, unquote(m.group(1)))
                self._send_json({"ok": True, "followed": followed, "dbStats": db.get_db_stats()})
                return

            # 3. 发布动态（含服务端内容安全拦截）
            if path == "/api/posts":
                res, err = db.create_post(CURRENT_USER_ID, body)
                if err:
                    self._send_json({"ok": False, "auditBlocked": True, "error": err}, 422)
                    return
                self._send_json({"ok": True, "post": res, "dbStats": db.get_db_stats()}, 201)
                return

            # 4. 点赞 / 收藏 / 转发 / 评论与二级回复
            m = re.match(r"^/api/posts/([^/]+)/(like|collect|share|comments)$", path)
            if m:
                post_id, sub_action = unquote(m.group(1)), m.group(2)
                if sub_action == "like":
                    res = db.toggle_post_interaction(CURRENT_USER_ID, post_id, "liked")
                    self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()})
                    return
                if sub_action == "collect":
                    res = db.toggle_post_interaction(CURRENT_USER_ID, post_id, "collected")
                    self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()})
                    return
                if sub_action == "share":
                    cnt = db.increment_post_share(post_id)
                    self._send_json({"ok": True, "share_count": cnt, "dbStats": db.get_db_stats()})
                    return
                if sub_action == "comments":
                    res, err = db.add_post_comment(post_id, body)
                    if err:
                        self._send_json({"ok": False, "error": err}, 422)
                        return
                    self._send_json({"ok": True, "comment": res, "dbStats": db.get_db_stats()}, 201)
                    return

            # 5. 发起约个遛弯卡片 & 接受/婉拒决策
            if path == "/api/walk-invites":
                res = db.create_walk_invite(body)
                self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()}, 201)
                return

            m = re.match(r"^/api/messages/([^/]+)/walk-decision$", path)
            if m:
                msg_id = unquote(m.group(1))
                db.decide_walk_invite(
                    body["convId"], msg_id, body["reply"], body.get("activePetName") or "七喜"
                )
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return

            # 6. IM 会话发送消息 & 已读标记
            m = re.match(r"^/api/conversations/([^/]+)/(messages|read)$", path)
            if m:
                conv_id, sub_act = unquote(m.group(1)), m.group(2)
                if sub_act == "messages":
                    res = db.append_chat_message(conv_id, body)
                    self._send_json({"ok": True, "message": res, "dbStats": db.get_db_stats()}, 201)
                    return
                if sub_act == "read":
                    db.mark_conversation_read(conv_id)
                    self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                    return

            if path == "/api/notifications/read":
                db.mark_all_notifications_read(body.get("category"))
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return

            # 7. 同城活动报名、兴趣小组、遛宠组队创建与审核
            m = re.match(r"^/api/events/([^/]+)/signup$", path)
            if m:
                res = db.toggle_event_signup(unquote(m.group(1)), body.get("petId") or "pet_qixi")
                self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()})
                return

            m = re.match(r"^/api/groups/([^/]+)/join$", path)
            if m:
                res = db.join_interest_group(unquote(m.group(1)), body.get("activePetName") or "七喜")
                self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()})
                return

            if path == "/api/walk-teams":
                res = db.create_walk_team(CURRENT_USER_ID, body)
                self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()}, 201)
                return

            m = re.match(r"^/api/walk-teams/([^/]+)/(apply|approve)$", path)
            if m:
                team_id, sub_act = unquote(m.group(1)), m.group(2)
                new_st = "pending" if sub_act == "apply" else "approved"
                res = db.update_walk_team_join(team_id, body.get("petId") or "pet_qixi", new_st)
                self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()})
                return

            # 8. 遛宠足迹打卡
            if path == "/api/walk-records":
                res = db.add_walk_record(CURRENT_USER_ID, body)
                self._send_json({"ok": True, "record": res, "dbStats": db.get_db_stats()}, 201)
                return

            # 9. 合规安全：黑名单、举报、注销账号与恢复、重置种子库
            if path == "/api/blacklist":
                db.add_blacklist_entry(
                    CURRENT_USER_ID,
                    body["userId"],
                    body.get("nickname") or "屏蔽用户",
                    body.get("reason") or "主动拉黑屏蔽",
                )
                self._send_json({"ok": True, "dbStats": db.get_db_stats()}, 201)
                return

            if path == "/api/reports":
                res = db.add_safety_report(CURRENT_USER_ID, body)
                self._send_json({"ok": True, "report": res, "dbStats": db.get_db_stats()}, 201)
                return

            if path == "/api/account/delete":
                db.update_preferences(CURRENT_USER_ID, {"accountDeletedDemo": True})
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return

            if path == "/api/account/restore":
                db.update_preferences(CURRENT_USER_ID, {"accountDeletedDemo": False})
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return

            if path == "/api/admin/reset-demo":
                db.init_db(force_reset=True)
                boot = db.fetch_bootstrap(CURRENT_USER_ID)
                self._send_json({"ok": True, "data": boot})
                return

            self._send_json({"ok": False, "error": f"Unknown POST endpoint: {path}"}, 404)
        except Exception as exc:
            traceback.print_exc()
            self._send_json({"ok": False, "error": str(exc)}, 500)


def run_server(port: int = DEFAULT_PORT) -> None:
    db.init_db()
    stats = db.get_db_stats()
    server = ThreadingHTTPServer(("127.0.0.1", port), ZhuaYouQuanHandler)
    print(f"🐾 爪友圈全栈服务已启动: http://127.0.0.1:{port}")
    print(f"📦 SQLite 数据库已挂载: {stats['dbPath']} ({stats['engine']})")
    print(f"📊 核心表初始记录: {stats['counts']}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n👋 服务已停止")
        server.server_close()


if __name__ == "__main__":
    import sys
    port_arg = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    run_server(port_arg)
