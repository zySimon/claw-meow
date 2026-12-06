#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
爪友圈 (PawCircle) — 生产级全栈 REST API、JWT 鉴权、真实上传与 SQLite 持久化验收测试
覆盖：
  1. 健康检查与敏感源码/数据库 403 访问隔离（含 auth.py / storage.py）
  2. 未鉴权访问业务接口强制返回 401 UNAUTHORIZED
  3. 微信 code2Session / 开发多账号登录签发独立 JWT 与新用户自动注册（isNewUser=True, petCount=0）
  4. 200m–500m 隐私脱敏校验（不返回 raw_lat / raw_lng）
  5. 真实二进制 PNG multipart/form-data 上传（POST /api/upload -> GET /uploads/...）及伪造脚本拒绝（400）
  6. 30秒建档 + 敏感词 422 拦截 + 发帖 + 二级楼中楼评论持久化
  7. 跨用户真实约遛闭环（用户 A 向用户 B 发约遛卡 -> 用户 B 视角反转看到 sender=='them' 并接受 -> 用户 A 看到 accepted）
  8. 遛宠组队、活动报名、足迹打卡、举报、拉黑与重置种子库
"""

import json
import os
import shutil
import urllib.error
import urllib.request
import uuid

BASE_URL = "http://127.0.0.1:8098"

# 1x1 合法 PNG 二进制流（89 50 4E 47 ...）
VALID_1X1_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc```\xf8\x0f\x00"
    b"\x01\x04\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
)


def api_call(method: str, path: str, body=None, token: str = ""):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {}
    if data is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(BASE_URL + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        try:
            return err.code, json.loads(raw)
        except Exception:
            return err.code, {"raw": raw}


def upload_multipart(path: str, filename: str, file_bytes: bytes, token: str = ""):
    boundary = f"----PawBoundary{uuid.uuid4().hex}"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode("utf-8") + file_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

    headers = {"Content-Type": f"multipart/form-data; boundary={boundary}"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(BASE_URL + path, data=body, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        return err.code, json.loads(raw)


def run_tests():
    # 先确保从一个干净的种子数据库开始
    code, reset_init = api_call("POST", "/api/admin/reset-demo", {})
    assert code == 200 and reset_init["ok"]

    # 1. 健康检查
    code, res = api_call("GET", "/api/health")
    assert code == 200 and res["ok"], f"Health check failed: {res}"

    # 2. 安全边界校验：禁止通过静态服务下载后端源码或 .db 文件
    for secret_path in ("/database.py", "/auth.py", "/storage.py", "/map_service.py", "/app.py", "/data/zhuayouquan.db"):
        code_sec, _ = api_call("GET", secret_path)
        assert code_sec == 403, f"Expected 403 on {secret_path}, got {code_sec}"

    # 3. JWT 强制鉴权校验：未携带 Token 返回 401
    for protected in [
        ("GET", "/api/bootstrap", None),
        ("GET", "/api/auth/me", None),
        ("POST", "/api/posts", {"content": "unauth"}),
        ("POST", "/api/upload", {}),
    ]:
        c_unauth, body_unauth = api_call(protected[0], protected[1], protected[2])
        assert c_unauth == 401 and body_unauth.get("code") == "UNAUTHORIZED", (
            f"Expected 401 on {protected[1]}, got {c_unauth}: {body_unauth}"
        )

    # 4. 微信登录 / 多账号登录 & 新用户自动注册
    code, login_a = api_call("POST", "/api/auth/wx-login", {"code": "wx_code_a", "devAccount": "u_me"})
    assert code == 200 and login_a["ok"] and login_a["token"]
    token_a = login_a["token"]
    assert login_a["user"]["id"] == "u_me"

    code, login_b = api_call("POST", "/api/auth/wx-login", {"code": "wx_code_b", "devAccount": "u_lucky"})
    assert code == 200 and login_b["ok"] and login_b["token"]
    token_b = login_b["token"]
    assert login_b["user"]["id"] == "u_lucky" and token_b != token_a

    code, login_new = api_call("POST", "/api/auth/wx-login", {"code": "wx_code_new", "devAccount": "new"})
    assert code == 200 and login_new["isNewUser"] is True and login_new["user"]["petCount"] == 0

    code, me_b = api_call("GET", "/api/auth/me", token=token_b)
    assert code == 200 and me_b["user"]["id"] == "u_lucky"

    # 5. Bootstrap 与 200m–500m 隐私脱敏校验
    code, boot = api_call("GET", "/api/bootstrap", token=token_a)
    assert code == 200 and boot["ok"] and boot["data"]["currentUser"]["id"] == "u_me"
    for p in boot["data"]["pets"]:
        assert "raw_lat" not in p and "raw_lng" not in p, "Privacy leak: raw_lat exposed!"
        assert "fuzzyLat" in p and "fuzzyLng" in p

    # 6. 真实二进制图片上传 & 伪造文件拒绝
    code, up_bad = upload_multipart("/api/upload", "evil.png", b"<script>alert(1)</script>", token=token_a)
    assert code == 400, f"Expected 400 on fake image, got {code}: {up_bad}"

    code, up_ok = upload_multipart("/api/upload", "pet_photo.png", VALID_1X1_PNG, token=token_a)
    assert code == 201 and up_ok["ok"] and up_ok["url"].startswith("/uploads/"), f"Upload failed: {up_ok}"

    with urllib.request.urlopen(BASE_URL + up_ok["url"], timeout=5) as img_resp:
        assert img_resp.status == 200
        assert img_resp.read() == VALID_1X1_PNG, "Uploaded file bytes mismatch!"

    # 7. 30秒建档 + 敏感词拦截 + 发帖（使用真实上传的 /uploads/... URL）+ 二级回复
    code, pet_res = api_call("POST", "/api/pets", {
        "id": "pet_test_shiba",
        "name": "小柴豆豆",
        "species": "dog",
        "breed": "柴犬",
        "gender": "male",
        "avatar": up_ok["url"],
        "tags": ["笑脸天使", "温顺亲人"],
    }, token=token_a)
    assert code == 201 and pet_res["ok"]

    code, blocked = api_call("POST", "/api/posts", {
        "pet_id": "pet_test_shiba",
        "content": "加我微信看代购微商特价狗粮",
    }, token=token_a)
    assert code == 422 and blocked.get("auditBlocked") is True

    code, post_ok = api_call("POST", "/api/posts", {
        "id": "post_test_1",
        "pet_id": "pet_test_shiba",
        "city": "合肥",
        "media_urls": [up_ok["url"]],
        "content": "用真实上传的萌照发第一条动态🐾",
        "topic_tags": ["遛狗", "日常"],
    }, token=token_a)
    assert code == 201 and post_ok["ok"]

    code, _ = api_call("POST", "/api/posts/post_test_1/comments", {
        "id": "c_test_parent",
        "pet_id": "pet_lucky",
        "pet_name": "柯基Lucky",
        "pet_gender": "male",
        "content": "欢迎小柴弟弟！",
    }, token=token_b)
    assert code == 201
    code, _ = api_call("POST", "/api/posts/post_test_1/comments", {
        "id": "r_test_child",
        "parent_id": "c_test_parent",
        "pet_id": "pet_test_shiba",
        "pet_name": "小柴豆豆",
        "pet_gender": "male",
        "reply_to_name": "柯基Lucky",
        "content": "谢谢 Lucky 哥哥！",
    }, token=token_a)
    assert code == 201

    # 8. 跨用户真实约遛闭环（用户 A 发送 -> 用户 B 视角反转收到 -> 用户 B 接受 -> 用户 A 看到 accepted）
    code, inv = api_call("POST", "/api/walk-invites", {
        "msg_id": "im_walk_cross",
        "target_pet_id": "pet_lucky",
        "my_pet_id": "pet_test_shiba",
        "walk_time": "周六 16:00",
        "walk_location": "天鹅湖公园南草坪",
        "note": "跨账号约遛测试！",
    }, token=token_a)
    assert code == 201 and inv["ok"]

    code, boot_b = api_call("GET", "/api/bootstrap", token=token_b)
    assert code == 200
    conv_for_b = next((c for c in boot_b["data"]["conversations"] if c["id"] == inv["convId"]), None)
    assert conv_for_b is not None, "User B did not receive cross-user conversation!"
    walk_msg_b = next((m for m in conv_for_b["messages"] if m["id"] == "im_walk_cross"), None)
    assert walk_msg_b is not None and walk_msg_b["sender"] == "them", "Sender perspective flip failed for User B!"

    code, dec = api_call("POST", "/api/messages/im_walk_cross/walk-decision", {
        "convId": inv["convId"],
        "reply": "accepted",
        "activePetName": "柯基Lucky",
    }, token=token_b)
    assert code == 200 and dec["ok"]

    code, boot_a2 = api_call("GET", "/api/bootstrap", token=token_a)
    conv_for_a = next((c for c in boot_a2["data"]["conversations"] if c["id"] == inv["convId"]), None)
    walk_msg_a = next((m for m in conv_for_a["messages"] if m["id"] == "im_walk_cross"), None)
    assert walk_msg_a["inviteStatus"] == "accepted" and "已达成约遛" in conv_for_a["scheduleBanner"]

    # 9. 遛宠组队、活动报名、足迹打卡、举报拉黑校验
    code, tm = api_call("POST", "/api/walk-teams", {
        "id": "wt_test_1",
        "captainPetId": "pet_test_shiba",
        "captainPetName": "小柴豆豆",
        "title": "周日翡翠湖小柴聚会局",
        "location_name": "翡翠湖迎宾草坪",
        "start_time": "周日 16:00",
        "max_members": 8,
        "safety_tags": ["需牵绳", "已打疫苗"],
    }, token=token_a)
    assert code == 201 and tm["ok"]

    code, _ = api_call("POST", "/api/events/ev_luogang_run/signup", {"petId": "pet_test_shiba"}, token=token_a)
    assert code == 200
    code, _ = api_call("POST", "/api/walk-records", {"petName": "小柴豆豆", "park": "天鹅湖草坪", "distanceKm": 3.1}, token=token_a)
    assert code == 201
    code, _ = api_call("POST", "/api/reports", {"targetName": "测试违规号", "reason": "微商广告"}, token=token_a)
    assert code == 201
    code, _ = api_call("POST", "/api/blacklist", {"userId": "u_test_bad", "nickname": "测试拉黑号"}, token=token_a)
    assert code == 201

    # 10. 新增：腾讯地图实时定位 / 逆地址解析 / 周边公园查询
    code, geo_res = api_call("GET", "/api/map/reverse-geocode?lat=31.7685&lng=117.3021", token=token_a)
    assert code == 200 and geo_res["ok"] and geo_res["city"] == "合肥"

    code, parks_res = api_call("GET", "/api/map/nearby-parks?lat=31.7685&lng=117.3021", token=token_a)
    assert code == 200 and parks_res["ok"] and len(parks_res["parks"]) >= 4
    assert parks_res["parks"][0]["distanceM"] <= parks_res["parks"][-1]["distanceM"]

    code, loc_res = api_call("PUT", "/api/me/location", {"lat": 31.7685, "lng": 117.3021}, token=token_a)
    assert code == 200 and loc_res["ok"] and loc_res["location"]["city"] == "合肥"
    for np in loc_res["nearbyPets"]:
        assert "raw_lat" not in np and "raw_lng" not in np
        assert np["fuzzyDistanceM"] >= 200

    # 11. 新增：用户自己照片与资料更改 + 宠物照片修改 & 越权 403 校验
    code, prof_res = api_call("PUT", "/api/me/profile", {
        "avatar": up_ok["url"],
        "nickname": "七喜麻麻",
    }, token=token_a)
    assert code == 200 and prof_res["ok"]
    assert prof_res["user"]["avatar"] == up_ok["url"] and prof_res["user"]["nickname"] == "七喜麻麻"

    code, me_a2 = api_call("GET", "/api/auth/me", token=token_a)
    assert code == 200 and me_a2["user"]["avatar"] == up_ok["url"]

    code, pet_upd = api_call("PUT", "/api/pets/pet_qixi", {"avatar": up_ok["url"]}, token=token_a)
    assert code == 200 and pet_upd["ok"] and pet_upd["pet"]["avatar"] == up_ok["url"]

    code, pet_forbid = api_call("PUT", "/api/pets/pet_lucky", {"name": "偷改"}, token=token_a)
    assert code == 403

    # 12. 新增：查看我的关注、我的粉丝、谁赞了我（含跨账号点赞联动）
    code, soc_res = api_call("GET", "/api/me/social-details", token=token_a)
    assert code == 200 and soc_res["ok"]
    assert soc_res["counts"]["following"] >= 2
    assert soc_res["counts"]["followers"] >= 3
    assert soc_res["counts"]["likesReceived"] >= 3
    prev_likes = soc_res["counts"]["likesReceived"]

    # 用户 B 点赞用户 A 的新动态 post_test_1，谁赞了我应实时 +1
    code, like_b = api_call("POST", "/api/posts/post_test_1/like", {}, token=token_b)
    assert code == 200 and like_b["liked"] is True
    code, soc_res2 = api_call("GET", "/api/me/social-details", token=token_a)
    assert code == 200 and soc_res2["counts"]["likesReceived"] == prev_likes + 1
    assert any(item["postId"] == "post_test_1" and item["likerUserId"] == "u_lucky" for item in soc_res2["likesReceived"])

    # 13. 新增：同城活动创建（含敏感词拦截 422）与兴趣小组创建（含自动群聊开通）
    code, ev_bad = api_call("POST", "/api/events", {"title": "代购微商线下推销"}, token=token_a)
    assert code == 422 and ev_bad.get("auditBlocked") is True

    code, ev_ok = api_call("POST", "/api/events", {
        "id": "ev_test_created",
        "petId": "pet_test_shiba",
        "title": "天鹅湖周末日落牵绳散步会",
        "location_name": "天鹅湖公园南草坪",
        "start_time": "周日 17:00",
        "max_members": 30,
        "cover_url": up_ok["url"],
        "safety_tags": ["需牵绳", "已打疫苗"],
    }, token=token_a)
    assert code == 201 and ev_ok["ok"] and ev_ok["event"]["id"] == "ev_test_created"

    code, grp_ok = api_call("POST", "/api/groups", {
        "id": "grp_test_shiba",
        "name": "合肥柴犬微笑联盟",
        "regionTag": "合肥同城 · 品种群",
        "hotTopic": "周末大家常去天鹅湖还是绿轴草坪呀？",
        "avatar": up_ok["url"],
        "activePetName": "小柴豆豆",
    }, token=token_a)
    assert code == 201 and grp_ok["ok"] and grp_ok["conversationId"] == "conv_grp_test_shiba"

    code, boot_after = api_call("GET", "/api/bootstrap", token=token_a)
    assert any(x["id"] == "ev_test_created" for x in boot_after["data"]["walk_teams"])
    assert any(g["id"] == "grp_test_shiba" for g in boot_after["data"]["interestGroups"])
    assert any(c["id"] == "conv_grp_test_shiba" for c in boot_after["data"]["conversations"])

    # 14. 清理测试上传文件 & 重置干净初始种子库
    uploads_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "uploads")
    if os.path.isdir(uploads_dir):
        shutil.rmtree(uploads_dir)
    code, reset_res = api_call("POST", "/api/admin/reset-demo", {})
    assert code == 200 and reset_res["ok"]

    print("✅ 生产级全栈测试全部通过（含定位/腾讯公园/头像资料/关注粉丝赞/活动与小组创建/JWT/脱敏/审核）！")


if __name__ == "__main__":
    run_tests()
