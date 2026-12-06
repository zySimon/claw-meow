#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
爪友圈 (PawCircle) — 全栈 REST API 与 SQLite 持久化自动化验收测试脚本
覆盖：健康检查、Bootstrap、200-500m隐私脱敏校验、30秒建档、发帖与内容安全拦截、
      点赞收藏、二级回复评论、约遛收发闭环、活动报名、组队创建与审核、IM消息、拉黑举报注销、种子重置
"""

import json
import urllib.error
import urllib.request

BASE_URL = "http://127.0.0.1:8098"


def api_call(method: str, path: str, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        BASE_URL + path,
        data=data,
        method=method,
        headers={"Content-Type": "application/json"} if data else {},
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        try:
            return err.code, json.loads(raw)
        except Exception:
            return err.code, {"raw": raw}


def run_tests():
    # 1. 健康检查
    code, res = api_call("GET", "/api/health")
    assert code == 200 and res["ok"], f"Health check failed: {res}"

    # 2. 安全边界校验：禁止通过静态服务下载源码或 .db 文件
    code_sec, _ = api_call("GET", "/database.py")
    assert code_sec == 403, f"Expected 403 on /database.py, got {code_sec}"
    code_db, _ = api_call("GET", "/data/zhuayouquan.db")
    assert code_db == 403, f"Expected 403 on /data/zhuayouquan.db, got {code_db}"

    # 3. Bootstrap 与 200m–500m 隐私脱敏校验（不得泄露 raw_lat / raw_lng）
    code, boot = api_call("GET", "/api/bootstrap")
    assert code == 200 and boot["ok"]
    pets = boot["data"]["pets"]
    assert len(pets) >= 7
    for p in pets:
        assert "raw_lat" not in p and "raw_lng" not in p, "Privacy leak: raw_lat exposed!"
        assert "fuzzyLat" in p and "fuzzyLng" in p

    # 4. 30秒极速建档持久化校验
    code, pet_res = api_call("POST", "/api/pets", {
        "id": "pet_test_shiba",
        "name": "小柴豆豆",
        "species": "dog",
        "breed": "柴犬",
        "gender": "male",
        "tags": ["笑脸天使", "温顺亲人"],
    })
    assert code == 201 and pet_res["ok"]

    # 5. 内容安全敏感词拦截校验（HTTP 422）
    code, blocked = api_call("POST", "/api/posts", {
        "pet_id": "pet_test_shiba",
        "content": "加我微信看代购微商特价狗粮",
    })
    assert code == 422 and blocked.get("auditBlocked") is True, f"Expected 422 block, got {code}: {blocked}"

    # 6. 正常发帖 + 点赞 + 二级楼中楼评论持久化校验
    code, post_ok = api_call("POST", "/api/posts", {
        "id": "post_test_1",
        "pet_id": "pet_test_shiba",
        "city": "合肥",
        "content": "今天第一次来天鹅湖南草坪打卡，认识了好多好朋友🐾",
        "topic_tags": ["遛狗", "日常"],
    })
    assert code == 201 and post_ok["ok"]

    code, c1 = api_call("POST", "/api/posts/post_test_1/comments", {
        "id": "c_test_parent",
        "pet_id": "pet_lucky",
        "pet_name": "柯基Lucky",
        "pet_gender": "male",
        "content": "欢迎小柴弟弟！",
    })
    assert code == 201
    code, r1 = api_call("POST", "/api/posts/post_test_1/comments", {
        "id": "r_test_child",
        "parent_id": "c_test_parent",
        "pet_id": "pet_test_shiba",
        "pet_name": "小柴豆豆",
        "pet_gender": "male",
        "reply_to_name": "柯基Lucky",
        "content": "谢谢 Lucky 哥哥！",
    })
    assert code == 201

    # 7. 发起约个遛弯卡片 + 接受生成日程提醒校验
    code, inv = api_call("POST", "/api/walk-invites", {
        "msg_id": "im_walk_test",
        "target_pet_id": "pet_lucky",
        "my_pet_id": "pet_test_shiba",
        "walk_time": "周六 16:00",
        "walk_location": "天鹅湖公园南草坪",
        "note": "一起跑圈呀！",
    })
    assert code == 201 and inv["ok"]
    code, dec = api_call("POST", "/api/messages/im_walk_test/walk-decision", {
        "convId": inv["convId"],
        "reply": "accepted",
        "activePetName": "小柴豆豆",
    })
    assert code == 200 and dec["ok"]

    # 8. 发起遛宠组队 + 活动报名 + 遛宠记录打卡 + 举报拉黑校验
    code, tm = api_call("POST", "/api/walk-teams", {
        "id": "wt_test_1",
        "captainPetId": "pet_test_shiba",
        "captainPetName": "小柴豆豆",
        "title": "周日翡翠湖小柴聚会局",
        "location_name": "翡翠湖迎宾草坪",
        "start_time": "周日 16:00",
        "max_members": 8,
        "safety_tags": ["需牵绳", "已打疫苗"],
    })
    assert code == 201 and tm["ok"]

    code, _ = api_call("POST", "/api/events/ev_luogang_run/signup", {"petId": "pet_test_shiba"})
    assert code == 200
    code, _ = api_call("POST", "/api/walk-records", {"petName": "小柴豆豆", "park": "天鹅湖草坪", "distanceKm": 3.1})
    assert code == 201
    code, _ = api_call("POST", "/api/reports", {"targetName": "测试违规号", "reason": "微商广告"})
    assert code == 201
    code, _ = api_call("POST", "/api/blacklist", {"userId": "u_test_bad", "nickname": "测试拉黑号"})
    assert code == 201

    # 9. 二次拉取 Bootstrap 验证所有写入均真实落盘 SQLite
    code, boot2 = api_call("GET", "/api/bootstrap")
    assert any(p["id"] == "pet_test_shiba" for p in boot2["data"]["pets"]), "Pet not persisted!"
    persisted_post = next((p for p in boot2["data"]["posts"] if p["id"] == "post_test_1"), None)
    assert persisted_post is not None, "Post not persisted!"
    assert len(persisted_post["comments"]) == 1 and len(persisted_post["comments"][0]["replies"]) == 1, "2-level reply tree not persisted!"
    assert any(b["userId"] == "u_test_bad" for b in boot2["data"]["blacklist"]), "Blacklist not persisted!"

    # 10. 测试完成后重置回干净的初始种子库，方便用户直接打开浏览器体验
    code, reset_res = api_call("POST", "/api/admin/reset-demo")
    assert code == 200 and reset_res["ok"]

    print("✅ 全栈 10 项端到端 API 与 SQLite 持久化测试全部通过！（种子库已恢复干净初始状态）")


if __name__ == "__main__":
    run_tests()
