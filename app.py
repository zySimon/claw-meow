#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
爪友圈 (PawCircle) — 生产级全栈 HTTP 服务与 RESTful API 路由引擎
支持：
  - 微信 code2Session 登录 + 本地多账号测试切换 + HS256 JWT 鉴权
  - 真实二进制图片/短视频上传（POST /api/upload）与安全访问（GET /uploads/*）
  - 微信官方内容安全 API（msgSecCheck / mediaCheckAsync）+ 本地词库兜底
  - SQLite WAL 持久化（零第三方 pip 依赖）
默认监听: http://127.0.0.1:8098
"""

import json
import mimetypes
import os
import re
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Optional, Tuple
from urllib.parse import parse_qs, unquote, urlparse

import auth
import database as db
import map_service
import storage

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PORT = int(os.environ.get("PORT", "8098"))


class ZhuaYouQuanHandler(BaseHTTPRequestHandler):
    server_version = "PawCircleServer/2.0"

    def log_message(self, fmt, *args):
        pass

    def _send_json(self, payload: dict, status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(raw)

    def _read_raw_body(self, max_bytes: int = storage.MAX_UPLOAD_BODY_BYTES) -> bytes:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return b""
        if length > max_bytes:
            raise ValueError(f"请求体超过最大限制 {max_bytes // (1024 * 1024)}MB")
        return self.rfile.read(length)

    def _read_json_body(self) -> dict:
        raw = self._read_raw_body(4 * 1024 * 1024).decode("utf-8")
        return json.loads(raw) if raw.strip() else {}

    def _require_auth(self) -> Optional[Tuple[str, str]]:
        """校验 JWT Bearer Token，失败直接返回 HTTP 401"""
        token = auth.extract_bearer_token(self.headers)
        payload, err = auth.verify_jwt(token)
        if err or not payload:
            self._send_json(
                {
                    "ok": False,
                    "code": "UNAUTHORIZED",
                    "error": err or "请先登录获取有效令牌",
                },
                401,
            )
            return None
        return payload["uid"], payload.get("openid") or ""

    def _serve_upload(self, rel_path: str) -> None:
        """安全读取持久化上传的媒体文件"""
        clean = unquote(rel_path).lstrip("/")
        upload_root = os.path.realpath(storage.UPLOAD_ROOT)
        full_path = os.path.realpath(os.path.join(upload_root, clean))
        if not full_path.startswith(upload_root + os.sep):
            self.send_error(403, "Forbidden")
            return
        if not os.path.isfile(full_path):
            self.send_error(404, "Not Found")
            return
        ctype, _ = mimetypes.guess_type(full_path)
        with open(full_path, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=86400")
        self.end_headers()
        self.wfile.write(data)

    def _serve_static(self, rel_path: str) -> None:
        clean = unquote(rel_path).lstrip("/")
        if not clean:
            clean = "index.html"
        full_path = os.path.realpath(os.path.join(BASE_DIR, clean))
        # 安全保护：禁止读取项目目录外或数据库/源码敏感后端文件
        if not full_path.startswith(os.path.realpath(BASE_DIR)):
            self.send_error(403, "Forbidden")
            return
        if os.path.basename(full_path) in ("database.py", "app.py", "auth.py", "storage.py", "map_service.py") or "/data/" in full_path:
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

        if path.startswith("/uploads/"):
            self._serve_upload(path[len("/uploads/"):])
            return

        if not path.startswith("/api/"):
            self._serve_static(path)
            return

        try:
            if path == "/api/health":
                self._send_json({"ok": True, "stats": db.get_db_stats()})
                return

            if path == "/api/auth/me":
                ctx = self._require_auth()
                if not ctx:
                    return
                uid, _ = ctx
                user = db.get_user_summary(uid)
                if not user:
                    self._send_json({"ok": False, "code": "UNAUTHORIZED", "error": "用户不存在"}, 401)
                    return
                self._send_json({"ok": True, "user": user})
                return

            if path == "/api/bootstrap":
                ctx = self._require_auth()
                if not ctx:
                    return
                uid, _ = ctx
                data = db.fetch_bootstrap(uid)
                self._send_json({"ok": True, "data": data})
                return

            if path == "/api/nearby/pets":
                ctx = self._require_auth()
                if not ctx:
                    return
                uid, _ = ctx
                boot = db.fetch_bootstrap(uid)
                nearby = [
                    p for p in boot["pets"]
                    if p["user_id"] != uid and p.get("fuzzyDistanceM", 0) > 0
                ]
                self._send_json({"ok": True, "pets": nearby})
                return

            if path == "/api/map/reverse-geocode":
                ctx = self._require_auth()
                if not ctx:
                    return
                qs = parse_qs(parsed.query)
                lat = float((qs.get("lat") or ["31.8162"])[0])
                lng = float((qs.get("lng") or ["117.2234"])[0])
                res = map_service.reverse_geocode(lat, lng)
                self._send_json(res)
                return

            if path == "/api/map/nearby-parks":
                ctx = self._require_auth()
                if not ctx:
                    return
                qs = parse_qs(parsed.query)
                lat = float((qs.get("lat") or ["31.8162"])[0])
                lng = float((qs.get("lng") or ["117.2234"])[0])
                keyword = (qs.get("keyword") or ["公园"])[0]
                res = map_service.search_nearby_parks(lat, lng, keyword)
                self._send_json(res)
                return

            if path == "/api/me/social-details":
                ctx = self._require_auth()
                if not ctx:
                    return
                uid, _ = ctx
                details = db.get_social_details(uid)
                self._send_json({"ok": True, **details})
                return

            self._send_json({"ok": False, "error": f"Unknown API endpoint: {path}"}, 404)
        except Exception as exc:
            traceback.print_exc()
            self._send_json({"ok": False, "error": str(exc)}, 500)

    def do_PUT(self):
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            ctx = self._require_auth()
            if not ctx:
                return
            uid, openid = ctx
            body = self._read_json_body()
            if path == "/api/me/preferences":
                db.update_preferences(uid, body)
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return

            if path == "/api/me/location":
                lat = float(body.get("lat") or 31.8162)
                lng = float(body.get("lng") or 117.2234)
                loc = db.update_user_location(uid, lat, lng, body.get("city"), body.get("address"))
                parks = map_service.search_nearby_parks(lat, lng)
                boot = db.fetch_bootstrap(uid)
                nearby = [
                    p for p in boot["pets"]
                    if p["user_id"] != uid and p.get("fuzzyDistanceM", 0) > 0
                ]
                self._send_json({
                    "ok": True,
                    "location": loc,
                    "parks": parks.get("parks", []),
                    "nearbyPets": nearby,
                    "dbStats": db.get_db_stats(),
                })
                return

            if path == "/api/me/profile":
                if body.get("nickname"):
                    wx_err = auth.wx_msg_sec_check(openid, body.get("nickname") or "")
                    if wx_err:
                        self._send_json({"ok": False, "auditBlocked": True, "error": wx_err}, 422)
                        return
                user, err = db.update_user_profile(uid, body)
                if err:
                    self._send_json({"ok": False, "error": err}, 422)
                    return
                self._send_json({"ok": True, "user": user, "dbStats": db.get_db_stats()})
                return

            m = re.match(r"^/api/pets/([^/]+)$", path)
            if m:
                pet_id = unquote(m.group(1))
                text_to_check = f"{body.get('name') or ''} {body.get('bio') or ''}".strip()
                if text_to_check:
                    wx_err = auth.wx_msg_sec_check(openid, text_to_check)
                    if wx_err:
                        self._send_json({"ok": False, "auditBlocked": True, "error": wx_err}, 422)
                        return
                pet, err, code = db.update_pet_profile(uid, pet_id, body)
                if err:
                    self._send_json({"ok": False, "error": err}, code)
                    return
                self._send_json({"ok": True, "pet": pet, "dbStats": db.get_db_stats()})
                return

            self._send_json({"ok": False, "error": f"Unknown PUT endpoint: {path}"}, 404)
        except Exception as exc:
            traceback.print_exc()
            self._send_json({"ok": False, "error": str(exc)}, 500)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            ctx = self._require_auth()
            if not ctx:
                return
            uid, _ = ctx
            m = re.match(r"^/api/blacklist/([^/]+)$", path)
            if m:
                blocked_uid = unquote(m.group(1))
                db.remove_blacklist_entry(uid, blocked_uid)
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
            # 0. 公开认证接口（无需事先携带 JWT）
            if path == "/api/auth/wx-login":
                body = self._read_json_body()
                code = body.get("code") or ""
                dev_account = body.get("devAccount")
                nickname = body.get("nickname")
                openid, auth_mode, err = auth.wx_code2session(code, dev_account)
                if err or not openid:
                    self._send_json({"ok": False, "error": err or "登录失败"}, 400)
                    return
                user, is_new = db.find_or_create_user_by_openid(openid, nickname)
                token = auth.issue_jwt(user["id"], openid)
                self._send_json({
                    "ok": True,
                    "token": token,
                    "user": user,
                    "isNewUser": is_new,
                    "authMode": auth_mode,
                })
                return

            if path == "/api/auth/dev-login":
                if os.environ.get("DISABLE_DEV_LOGIN") == "1":
                    self._send_json({"ok": False, "error": "生产环境已禁用开发快捷登录"}, 403)
                    return
                body = self._read_json_body()
                account = body.get("account") or "u_me"
                openid, auth_mode, err = auth.wx_code2session("dev_code", account)
                if err or not openid:
                    self._send_json({"ok": False, "error": err or "开发登录失败"}, 400)
                    return
                user, is_new = db.find_or_create_user_by_openid(openid, body.get("nickname"))
                token = auth.issue_jwt(user["id"], openid)
                self._send_json({
                    "ok": True,
                    "token": token,
                    "user": user,
                    "isNewUser": is_new,
                    "authMode": auth_mode,
                })
                return

            # 0b. 重置演示种子库（供演示面板与自动化测试使用）
            if path == "/api/admin/reset-demo":
                db.init_db(force_reset=True)
                user, _ = db.find_or_create_user_by_openid("wx_987654321")
                token = auth.issue_jwt(user["id"], "wx_987654321")
                boot = db.fetch_bootstrap(user["id"])
                self._send_json({"ok": True, "token": token, "data": boot})
                return

            # 其余所有业务写接口均需携带有效 JWT
            ctx = self._require_auth()
            if not ctx:
                return
            uid, openid = ctx

            # 真实文件上传（multipart/form-data）
            if path == "/api/upload":
                ctype = self.headers.get("Content-Type") or ""
                try:
                    raw_body = self._read_raw_body()
                except ValueError as ve:
                    self._send_json({"ok": False, "error": str(ve)}, 413)
                    return
                filename, file_bytes, parse_err = storage.parse_multipart_file(ctype, raw_body)
                if parse_err or file_bytes is None:
                    self._send_json({"ok": False, "error": parse_err or "文件解析失败"}, 400)
                    return
                result, save_err, code = storage.get_storage().save(file_bytes, filename or "")
                if save_err or not result:
                    self._send_json({"ok": False, "error": save_err or "保存失败"}, code)
                    return
                media_type_int = 2 if result["mediaType"] == "image" else 1
                host = self.headers.get("Host") or f"127.0.0.1:{DEFAULT_PORT}"
                audit = auth.wx_media_check_async(openid, f"http://{host}{result['url']}", media_type_int)
                self._send_json({
                    "ok": True,
                    **result,
                    "mediaCheck": audit,
                    "dbStats": db.get_db_stats(),
                }, 201)
                return

            body = self._read_json_body()

            # 1. 新建宠物档案（30秒极速建档）
            if path == "/api/pets":
                res = db.create_pet(uid, body)
                self._send_json({"ok": True, "pet": res, "dbStats": db.get_db_stats()}, 201)
                return

            # 2. 关注 / 取消关注宠物
            m = re.match(r"^/api/pets/([^/]+)/follow$", path)
            if m:
                followed = db.toggle_follow_pet(uid, unquote(m.group(1)))
                self._send_json({"ok": True, "followed": followed, "dbStats": db.get_db_stats()})
                return

            # 3. 发布动态（微信 msgSecCheck + 本地词库双重内容安全审核）
            if path == "/api/posts":
                wx_err = auth.wx_msg_sec_check(openid, body.get("content") or "")
                if wx_err:
                    self._send_json({"ok": False, "auditBlocked": True, "error": wx_err}, 422)
                    return
                res, err = db.create_post(uid, body)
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
                    res = db.toggle_post_interaction(uid, post_id, "liked")
                    self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()})
                    return
                if sub_action == "collect":
                    res = db.toggle_post_interaction(uid, post_id, "collected")
                    self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()})
                    return
                if sub_action == "share":
                    cnt = db.increment_post_share(post_id)
                    self._send_json({"ok": True, "share_count": cnt, "dbStats": db.get_db_stats()})
                    return
                if sub_action == "comments":
                    wx_err = auth.wx_msg_sec_check(openid, body.get("content") or "")
                    if wx_err:
                        self._send_json({"ok": False, "error": wx_err}, 422)
                        return
                    res, err = db.add_post_comment(post_id, body)
                    if err:
                        self._send_json({"ok": False, "error": err}, 422)
                        return
                    self._send_json({"ok": True, "comment": res, "dbStats": db.get_db_stats()}, 201)
                    return

            # 5. 发起约个遛弯卡片 & 接受/婉拒决策
            if path == "/api/walk-invites":
                res = db.create_walk_invite(uid, body)
                self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()}, 201)
                return

            m = re.match(r"^/api/messages/([^/]+)/walk-decision$", path)
            if m:
                msg_id = unquote(m.group(1))
                db.decide_walk_invite(
                    body["convId"], msg_id, body["reply"], uid, body.get("activePetName") or "七喜"
                )
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return

            # 6. IM 会话发送消息 & 已读标记
            m = re.match(r"^/api/conversations/([^/]+)/(messages|read)$", path)
            if m:
                conv_id, sub_act = unquote(m.group(1)), m.group(2)
                if sub_act == "messages":
                    res = db.append_chat_message(conv_id, uid, body)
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

            # 7. 同城活动创建/报名、兴趣小组创建/加入、遛宠组队创建与审核
            if path == "/api/events":
                wx_err = auth.wx_msg_sec_check(openid, f"{body.get('title') or ''} {body.get('desc') or ''}")
                if wx_err:
                    self._send_json({"ok": False, "auditBlocked": True, "error": wx_err}, 422)
                    return
                ev, err = db.create_event(uid, body)
                if err:
                    self._send_json({"ok": False, "auditBlocked": True, "error": err}, 422)
                    return
                self._send_json({"ok": True, "event": ev, "dbStats": db.get_db_stats()}, 201)
                return

            if path == "/api/groups":
                wx_err = auth.wx_msg_sec_check(openid, f"{body.get('name') or ''} {body.get('hotTopic') or ''}")
                if wx_err:
                    self._send_json({"ok": False, "auditBlocked": True, "error": wx_err}, 422)
                    return
                res, err = db.create_interest_group(uid, body)
                if err:
                    self._send_json({"ok": False, "auditBlocked": True, "error": err}, 422)
                    return
                self._send_json({"ok": True, **res, "dbStats": db.get_db_stats()}, 201)
                return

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
                res = db.create_walk_team(uid, body)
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
                res = db.add_walk_record(uid, body)
                self._send_json({"ok": True, "record": res, "dbStats": db.get_db_stats()}, 201)
                return

            # 9. 合规安全：黑名单、举报、注销账号与恢复
            if path == "/api/blacklist":
                db.add_blacklist_entry(
                    uid,
                    body["userId"],
                    body.get("nickname") or "屏蔽用户",
                    body.get("reason") or "主动拉黑屏蔽",
                )
                self._send_json({"ok": True, "dbStats": db.get_db_stats()}, 201)
                return

            if path == "/api/reports":
                res = db.add_safety_report(uid, body)
                self._send_json({"ok": True, "report": res, "dbStats": db.get_db_stats()}, 201)
                return

            if path == "/api/account/delete":
                db.update_preferences(uid, {"accountDeletedDemo": True})
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
                return

            if path == "/api/account/restore":
                db.update_preferences(uid, {"accountDeletedDemo": False})
                self._send_json({"ok": True, "dbStats": db.get_db_stats()})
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
    print(f"🔐 JWT 鉴权 & 微信 code2Session 就绪 (模式: {'微信生产模式' if (auth.WX_APPID and auth.WX_SECRET) else '本地测试号联调模式'})")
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
