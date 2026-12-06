#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
爪友圈 (PawCircle) — SQLite 数据库引擎与领域存储层
严格按照 PRD 2.3 核心数据模型建表：
  1. users          主人账号与偏好设置
  2. pets           多宠档案（含服务端 200m–500m 隐私模糊偏移计算）
  3. posts          社区图文/短视频动态
  4. walk_teams     遛宠组队与同城活动
  5. messages       IM 私聊/群聊与约遛卡片消息
以及关联支撑表：
  post_comments, post_interactions, pet_follows, conversations,
  interest_groups, walk_records, user_blacklist, safety_reports, notifications
"""

import hashlib
import json
import math
import os
import random
import sqlite3
import threading
import time
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import map_service
import storage

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "zhuayouquan.db")

_INIT_LOCK = threading.Lock()

OWNER_SVG_AVATAR = (
    "data:image/svg+xml;utf8,"
    "%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20120%20120%22%3E"
    "%3Crect%20width%3D%22120%22%20height%3D%22120%22%20rx%3D%2260%22%20fill%3D%22%23FFE4CC%22%2F%3E"
    "%3Ccircle%20cx%3D%2260%22%20cy%3D%2248%22%20r%3D%2222%22%20fill%3D%22%23FFD3B6%22%2F%3E"
    "%3Cpath%20d%3D%22M36%2046C36%2028%2084%2028%2084%2046C84%2038%2074%2033%2060%2033C46%2033%2036%2038%2036%2046Z%22%20fill%3D%22%234A3731%22%2F%3E"
    "%3Cpath%20d%3D%22M26%20110C30%2082%2044%2074%2060%2074C76%2074%2090%2082%2094%20110Z%22%20fill%3D%22%23FF7A3D%22%2F%3E"
    "%3Ccircle%20cx%3D%2253%22%20cy%3D%2249%22%20r%3D%222.3%22%20fill%3D%22%232C2623%22%2F%3E"
    "%3Ccircle%20cx%3D%2267%22%20cy%3D%2249%22%20r%3D%222.3%22%20fill%3D%22%232C2623%22%2F%3E"
    "%3Cpath%20d%3D%22M55%2056Q60%2060%2065%2056%22%20stroke%3D%22%23C85A32%22%20stroke-width%3D%222%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E"
    "%3C%2Fsvg%3E"
)

# 内容安全敏感词库（模拟微信内容安全 msgSecCheck API）
BANNED_KEYWORDS = ["代购微商", "赌博", "违禁", "虐待", "假药", "色情", "诈骗"]


def now_str() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def short_time_str() -> str:
    return datetime.now().strftime("%H:%M")


def get_conn() -> sqlite3.Connection:
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def compute_fuzzy_location(pet_id: str, raw_lat: float, raw_lng: float, base_dist_m: int) -> Tuple[float, float, int]:
    """
    PRD 2.2 隐私保护硬性规则：
    服务端强制将真实家庭坐标随机模糊偏移 200m–500m，绝不向前端暴露精确门牌经纬度。
    使用基于 pet_id 的确定性伪随机偏移，保证同一会话刷新不闪烁跳变且无法反推真实点。
    """
    digest = hashlib.sha256(f"zyq_privacy_salt_{pet_id}".encode("utf-8")).hexdigest()
    seed_a = int(digest[:8], 16) / 0xFFFFFFFF
    seed_b = int(digest[8:16], 16) / 0xFFFFFFFF
    offset_meters = 200.0 + seed_a * 300.0  # 严格落在 [200m, 500m]
    angle = seed_b * 2.0 * math.pi

    d_lat = (offset_meters * math.cos(angle)) / 111320.0
    d_lng = (offset_meters * math.sin(angle)) / (111320.0 * max(0.2, math.cos(math.radians(raw_lat))))
    fuzzy_dist = base_dist_m if base_dist_m > 0 else int(round(offset_meters / 10.0) * 10)
    return round(raw_lat + d_lat, 5), round(raw_lng + d_lng, 5), fuzzy_dist


SCHEMA_SQL = """
-- 1. users 表（PRD 核心表 1）
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    openid TEXT,
    phone TEXT,
    nickname TEXT NOT NULL,
    display_id TEXT,
    avatar TEXT,
    city TEXT DEFAULT '合肥',
    following_count INTEGER DEFAULT 0,
    followers_count INTEGER DEFAULT 0,
    likes_received TEXT DEFAULT '0',
    active_pet_id TEXT DEFAULT 'pet_qixi',
    location_granted INTEGER DEFAULT 1,
    wx_subscribe INTEGER DEFAULT 1,
    app_push INTEGER DEFAULT 1,
    privacy_stranger_walk INTEGER DEFAULT 1,
    privacy_show_vaccine INTEGER DEFAULT 1,
    poster_pet_id TEXT DEFAULT 'pet_qixi',
    poster_theme TEXT DEFAULT 'warm',
    poster_slogan TEXT DEFAULT '',
    is_deleted INTEGER DEFAULT 0,
    last_lat REAL DEFAULT 31.8162,
    last_lng REAL DEFAULT 117.2234,
    last_address TEXT DEFAULT '合肥·天鹅湖片区',
    created_at TEXT NOT NULL
);

-- 2. pets 表（PRD 核心表 2：支持 1 主人 N 宠物双身份架构）
CREATE TABLE IF NOT EXISTS pets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    species TEXT NOT NULL,          -- dog / cat / other
    breed TEXT NOT NULL,
    gender TEXT NOT NULL,           -- male / female
    age_text TEXT DEFAULT '1岁',
    birthday TEXT,
    tags TEXT DEFAULT '[]',         -- JSON array
    vaccine_verified INTEGER DEFAULT 1,
    neutered INTEGER DEFAULT 1,
    leash_habit INTEGER DEFAULT 1,
    avatar TEXT,
    is_default INTEGER DEFAULT 0,
    bio TEXT DEFAULT '',
    album_json TEXT DEFAULT '[]',
    city TEXT DEFAULT '合肥',
    raw_lat REAL DEFAULT 31.816,    -- 仅服务端内部保存，API 绝不明文返回
    raw_lng REAL DEFAULT 117.223,
    fuzzy_distance_m INTEGER DEFAULT 0,
    active_minutes_ago INTEGER DEFAULT 5,
    is_walking_now INTEGER DEFAULT 0,
    walk_spot TEXT DEFAULT '',
    status_mood TEXT DEFAULT '',
    map_x REAL DEFAULT 50,
    map_y REAL DEFAULT 50,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 3. posts 表（PRD 核心表 3：图文与短视频动态）
CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    pet_id TEXT NOT NULL,
    city TEXT DEFAULT '合肥',
    content TEXT NOT NULL,
    media_type TEXT DEFAULT 'images',
    video_duration TEXT DEFAULT '',
    media_urls TEXT DEFAULT '[]',   -- JSON array
    topic_tags TEXT DEFAULT '[]',   -- JSON array
    location_name TEXT DEFAULT '',
    distance_text TEXT DEFAULT '',
    lat REAL DEFAULT 31.816,
    lng REAL DEFAULT 117.223,
    like_count INTEGER DEFAULT 0,
    collect_count INTEGER DEFAULT 0,
    share_count INTEGER DEFAULT 0,
    comment_count INTEGER DEFAULT 0,
    created_text TEXT DEFAULT '刚刚',
    status TEXT DEFAULT 'approved',
    created_at TEXT NOT NULL
);

-- 动态评论与二级回复表（parent_id 为空表示一级评论，非空表示二级回复）
CREATE TABLE IF NOT EXISTS post_comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    parent_id TEXT,
    pet_id TEXT NOT NULL,
    pet_name TEXT NOT NULL,
    pet_gender TEXT NOT NULL,
    pet_avatar TEXT,
    reply_to_name TEXT DEFAULT '',
    content TEXT NOT NULL,
    time_text TEXT DEFAULT '刚刚',
    created_at TEXT NOT NULL,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
);

-- 用户点赞与收藏关系表
CREATE TABLE IF NOT EXISTS post_interactions (
    user_id TEXT NOT NULL,
    post_id TEXT NOT NULL,
    liked INTEGER DEFAULT 0,
    collected INTEGER DEFAULT 0,
    liked_at TEXT DEFAULT '',
    PRIMARY KEY (user_id, post_id)
);

-- 宠物关注关系表
CREATE TABLE IF NOT EXISTS pet_follows (
    follower_user_id TEXT NOT NULL,
    pet_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (follower_user_id, pet_id)
);

-- 4. walk_teams 表（PRD 核心表 4：遛宠组队 walk 与同城活动 event）
CREATE TABLE IF NOT EXISTS walk_teams (
    id TEXT PRIMARY KEY,
    creator_id TEXT NOT NULL,
    captain_pet_id TEXT DEFAULT '',
    organizer_role TEXT DEFAULT '宠友发起',
    title TEXT NOT NULL,
    type TEXT NOT NULL,             -- 'walk' | 'event'
    city TEXT DEFAULT '合肥',
    park_name TEXT DEFAULT '',
    location_name TEXT NOT NULL,
    detail_address TEXT DEFAULT '',
    lat REAL DEFAULT 31.816,
    lng REAL DEFAULT 117.223,
    start_time TEXT NOT NULL,
    current_members INTEGER DEFAULT 1,
    max_members INTEGER DEFAULT 8,
    member_pet_ids TEXT DEFAULT '[]',
    cover_url TEXT DEFAULT '',
    event_tags TEXT DEFAULT '[]',
    safety_tags TEXT DEFAULT '[]',
    route_distance_km TEXT DEFAULT '2.6 km',
    route_waypoints TEXT DEFAULT '[]',
    joined INTEGER DEFAULT 0,
    joined_pet_id TEXT DEFAULT '',
    join_state TEXT DEFAULT 'none', -- 'none' | 'pending' | 'approved'
    conversation_id TEXT DEFAULT '',
    desc_note TEXT DEFAULT '',
    status TEXT DEFAULT 'open',
    created_at TEXT NOT NULL
);

-- 兴趣小组表
CREATE TABLE IF NOT EXISTS interest_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    region_tag TEXT NOT NULL,
    members_count INTEGER DEFAULT 100,
    today_posts INTEGER DEFAULT 10,
    avatar TEXT,
    joined INTEGER DEFAULT 0,
    conversation_id TEXT NOT NULL,
    hot_topic TEXT DEFAULT ''
);

-- IM 会话表
CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    is_group INTEGER DEFAULT 0,
    team_id TEXT DEFAULT '',
    owner_user_id TEXT DEFAULT 'u_me',
    target_pet_id TEXT DEFAULT '',
    target_user_id TEXT DEFAULT '',
    title TEXT NOT NULL,
    gender TEXT DEFAULT '',
    avatar TEXT DEFAULT '',
    unread_count INTEGER DEFAULT 0,
    updated_text TEXT DEFAULT '刚刚',
    schedule_banner TEXT DEFAULT '',
    sort_order INTEGER DEFAULT 0
);

-- 5. messages 表（PRD 核心表 5：支持 text / image / location / walk_invite）
CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    receiver_id TEXT NOT NULL,
    sender_role TEXT NOT NULL,      -- 'me' | 'them'
    sender_name TEXT DEFAULT '',
    my_pet_name TEXT DEFAULT '',
    msg_type TEXT NOT NULL,         -- 'text' | 'image' | 'location' | 'walk_invite'
    content TEXT DEFAULT '',
    extra_json TEXT DEFAULT '{}',   -- 存放 walkTime, walkLocation, imageUrl, locationName 等
    invite_status TEXT DEFAULT '',  -- 'pending' | 'accepted' | 'declined'
    is_read INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

-- 顶部聚合通知明细表（赞藏/关注/评论）
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,         -- 'likes' | 'follows' | 'comments'
    pet_id TEXT DEFAULT '',
    pet_name TEXT NOT NULL,
    avatar TEXT DEFAULT '',
    detail_text TEXT NOT NULL,
    time_text TEXT DEFAULT '刚刚',
    unread INTEGER DEFAULT 1
);

-- 遛宠历史打卡足迹表
CREATE TABLE IF NOT EXISTS walk_records (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    date_text TEXT NOT NULL,
    pet_name TEXT NOT NULL,
    park TEXT NOT NULL,
    distance_km REAL DEFAULT 2.0,
    duration_min INTEGER DEFAULT 30,
    buddies_json TEXT DEFAULT '[]',
    created_at TEXT NOT NULL
);

-- 黑名单与举报合规表（PRD 模块 7 硬性要求）
CREATE TABLE IF NOT EXISTS user_blacklist (
    user_id TEXT NOT NULL,
    blocked_user_id TEXT NOT NULL,
    nickname TEXT NOT NULL,
    reason TEXT DEFAULT '',
    blocked_at TEXT NOT NULL,
    PRIMARY KEY (user_id, blocked_user_id)
);

CREATE TABLE IF NOT EXISTS safety_reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT NOT NULL,
    target_uid TEXT DEFAULT '',
    target_name TEXT NOT NULL,
    reason TEXT NOT NULL,
    note TEXT DEFAULT '',
    status TEXT DEFAULT '受理核查中',
    created_at TEXT NOT NULL
);
"""


def seed_initial_data(conn: sqlite3.Connection) -> None:
    """灌入与设计稿一致的丰富初始同城社区种子数据"""
    ts = now_str()

    # 1. Users
    users = [
        ("u_me", "wx_987654321", "138****6688", "爱宠主人", "987654321", OWNER_SVG_AVATAR, "合肥",
         42, 186, "1.2k", "pet_qixi", 1, 1, 1, 1, 1, "pet_qixi", "warm",
         "两岁阳光金毛弟弟，狂犬+联苗齐全，会接飞盘不护食，想找周末一起去草坪奔跑的好朋友！", 0, ts),
        ("u_lucky", "wx_102", "139****1120", "阿泽在遛弯", "100201", OWNER_SVG_AVATAR, "合肥",
         65, 328, "2.1k", "pet_lucky", 1, 1, 1, 1, 1, "pet_lucky", "warm", "", 0, ts),
        ("u_naicha", "wx_103", "150****3391", "林小鹿", "100202", OWNER_SVG_AVATAR, "合肥",
         88, 512, "4.3k", "pet_naicha", 1, 1, 1, 1, 1, "pet_naicha", "warm", "", 0, ts),
        ("u_oreo", "wx_104", "186****7742", "飞盘老周", "100203", OWNER_SVG_AVATAR, "合肥",
         51, 690, "5.8k", "pet_oreo", 1, 1, 1, 1, 1, "pet_oreo", "warm", "", 0, ts),
        ("u_tuanzi", "wx_105", "137****9018", "甜桃妈妈", "100204", OWNER_SVG_AVATAR, "合肥",
         120, 430, "3.1k", "pet_tuanzi", 1, 1, 1, 1, 1, "pet_tuanzi", "warm", "", 0, ts),
        ("u_paofu", "wx_106", "159****4501", "苏苏养猫记", "100205", OWNER_SVG_AVATAR, "合肥",
         74, 910, "8.2k", "pet_paofu", 1, 1, 1, 1, 1, "pet_paofu", "warm", "", 0, ts),
    ]
    conn.executemany(
        """INSERT INTO users (
            id, openid, phone, nickname, display_id, avatar, city,
            following_count, followers_count, likes_received, active_pet_id,
            location_granted, wx_subscribe, app_push, privacy_stranger_walk,
            privacy_show_vaccine, poster_pet_id, poster_theme, poster_slogan,
            is_deleted, created_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        users,
    )

    # 2. Pets
    pets = [
        ("pet_qixi", "u_me", "七喜", "dog", "金毛犬", "male", "2岁", "2024-10-15",
         json.dumps(["社牛本牛", "飞盘十级", "温顺亲人"], ensure_ascii=False), 1, 1, 1,
         "./assets/images/golden_park.jpg", 1,
         "看到草坪和网球就走不动道的阳光大金毛，最喜欢交新朋友！",
         json.dumps(["./assets/images/golden_park.jpg", "./assets/images/lawn_event.jpg"]),
         "合肥", 31.8162, 117.2234, 0, 1, 1, "天鹅湖公园南草坪", "", 50, 50, ts),

        ("pet_nuomi", "u_me", "糯米", "cat", "海双布偶猫", "female", "1岁半", "2025-05-20",
         json.dumps(["慢热甜妹", "冻干脑袋", "窗台观察员"], ensure_ascii=False), 1, 1, 1,
         "./assets/images/ragdoll_sun.jpg", 0,
         "在家是粘人精小公主，好天气会坐宠物推车去绿轴晒太阳~",
         json.dumps(["./assets/images/ragdoll_sun.jpg", "./assets/images/british_cat.jpg"]),
         "合肥", 31.8162, 117.2234, 0, 5, 0, "绿轴公园木栈道", "", 50, 50, ts),

        ("pet_lucky", "u_lucky", "柯基Lucky", "dog", "威尔士柯基", "male", "1岁8个月", "2025-03-18",
         json.dumps(["电动肥臀", "脾气超好", "随行牵绳"], ensure_ascii=False), 1, 1, 1,
         "./assets/images/corgi_walk.jpg", 1,
         "底盘超稳的小短腿，对所有狗狗都超友好，从不护食护玩具~",
         json.dumps(["./assets/images/corgi_walk.jpg", "./assets/images/puppy_party.jpg"]),
         "合肥", 31.8181, 117.2212, 280, 3, 1, "天鹅湖公园南草坪",
         "正在南草坪追泡泡，求同体型修狗偶遇一起放电！", 38, 42, ts),

        ("pet_naicha", "u_naicha", "猫咪奶茶", "cat", "金渐层英短", "female", "2岁", "2024-11-08",
         json.dumps(["圆脸大眼", "好奇宝宝", "可推车出门"], ensure_ascii=False), 1, 1, 1,
         "./assets/images/british_cat.jpg", 1,
         "十斤半的实心小金猪，给点猫条就能摸肚皮。",
         json.dumps(["./assets/images/british_cat.jpg", "./assets/images/ragdoll_sun.jpg"]),
         "合肥", 31.8135, 117.2279, 350, 12, 0, "绿轴公园木栈道",
         "周末天气好会坐宠物推车去绿轴晒太阳，欢迎猫友贴贴~", 66, 31, ts),

        ("pet_oreo", "u_oreo", "奥利奥", "dog", "边境牧羊犬", "male", "3岁", "2023-09-12",
         json.dumps(["飞盘搭子", "智商在线", "精力旺盛"], ensure_ascii=False), 1, 1, 1,
         "./assets/images/border_collie.jpg", 1,
         "接飞盘命中率 95%，会握手转圈装死，寻找耐跑型玩伴！",
         json.dumps(["./assets/images/border_collie.jpg", "./assets/images/golden_park.jpg"]),
         "合肥", 31.7685, 117.3021, 430, 6, 1, "骆岗中央公园萌宠区",
         "带了3个软飞盘！有没有金毛/边牧/拉布拉多一起跑圈？", 73, 63, ts),

        ("pet_tuanzi", "u_tuanzi", "棉花糖团子", "dog", "比熊犬", "female", "1岁2个月", "2025-09-25",
         json.dumps(["小型犬友好", "粘人小甜豆", "已打全苗"], ensure_ascii=False), 1, 0, 1,
         "./assets/images/puppy_party.jpg", 1,
         "移动的白色棉花糖，胆子一点点大起来啦！",
         json.dumps(["./assets/images/puppy_party.jpg", "./assets/images/indoor_party.jpg"]),
         "合肥", 31.7824, 117.2055, 490, 19, 1, "翡翠湖迎宾草坪",
         "刚洗完澡香喷喷的，想找温柔的小型犬妹妹交朋友~", 24, 68, ts),

        ("pet_paofu", "u_paofu", "芝士泡芙", "cat", "布偶猫", "female", "2岁4个月", "2024-08-03",
         json.dumps(["仙女喵", "爱梳毛", "安静乖巧"], ensure_ascii=False), 0, 1, 1,
         "./assets/images/ragdoll_sun.jpg", 1,
         "湛蓝大眼睛的长毛甜妹，对逗猫棒毫无抵抗力。",
         json.dumps(["./assets/images/ragdoll_sun.jpg"]),
         "合肥", 31.8109, 117.2188, 640, 42, 0, "天鹅湖万象城宠物友好街区",
         "求推荐同城靠谱洗护店，顺便交个同小区猫友互助喂猫~", 53, 74, ts),
    ]
    conn.executemany(
        """INSERT INTO pets VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        pets,
    )

    conn.executemany(
        "INSERT INTO pet_follows VALUES (?,?,?)",
        [
            ("u_me", "pet_lucky", ts),
            ("u_me", "pet_naicha", ts),
            ("u_lucky", "pet_qixi", "2026-12-06 09:15:00"),
            ("u_oreo", "pet_qixi", "2026-12-06 08:40:00"),
            ("u_tuanzi", "pet_qixi", "2026-12-05 21:10:00"),
            ("u_naicha", "pet_nuomi", "2026-12-05 18:20:00"),
        ],
    )

    # 3. Posts & Comments & Interactions
    posts = [
        ("post_1", "u_lucky", "pet_lucky", "合肥",
         "今天合肥的阳光也太舒服啦☀️ 带 Lucky 来天鹅湖大草坪狂奔了四十分钟，偶遇了两只超有礼貌的大金毛！周末下午准备再组个小型狗狗奔跑局，全程牵绳+备好拾便袋，附近毛孩子一起来玩呀🐾",
         "images", "",
         json.dumps(["./assets/images/corgi_walk.jpg", "./assets/images/golden_park.jpg"]),
         json.dumps(["遛狗", "日常", "合肥同城局"], ensure_ascii=False),
         "合肥·天鹅湖公园南草坪", "280m", 31.816, 117.223, 128, 36, 14, 3, "18分钟前", "approved", "2026-12-06 01:00:00"),

        ("post_2", "u_oreo", "pet_oreo", "合肥",
         "【35秒训犬干货】很多宠友问奥利奥怎么练出“草坪远距离一叫就回”和定格接盘的！其实只要掌握响片奖励节奏 + 10米长绳过渡，两周就能稳稳唤回，再也不怕撒手没啦👇",
         "video", "00:35",
         json.dumps(["./assets/images/border_collie.jpg"]),
         json.dumps(["养宠经验", "萌宠", "遛狗"], ensure_ascii=False),
         "合肥·骆岗中央公园萌宠乐园", "430m", 31.768, 117.302, 342, 189, 56, 1, "1小时前", "approved", "2026-12-06 00:20:00"),

        ("post_3", "u_naicha", "pet_naicha", "合肥",
         "午后三点的奶油色阳光洒在飘窗上，奶茶揣着小手手打呼噜的声音真的太治愈了🧡 顺便问问同城猫友，换季掉毛期你们给主子吃哪款鱼油呀？",
         "images", "",
         json.dumps(["./assets/images/british_cat.jpg", "./assets/images/ragdoll_sun.jpg"]),
         json.dumps(["萌宠", "日常", "养宠经验"], ensure_ascii=False),
         "合肥·绿轴公园西侧社区", "350m", 31.812, 117.229, 96, 27, 8, 0, "2小时前", "approved", "2026-12-05 23:30:00"),

        ("post_4", "u_me", "pet_qixi", "合肥",
         "今天带七喜在天鹅湖草坪练习接飞盘，连着接住 8 个球开心到咧嘴笑🐶☀️ 周末下午继续约草坪跑圈呀！",
         "images", "",
         json.dumps(["./assets/images/golden_park.jpg", "./assets/images/lawn_event.jpg"]),
         json.dumps(["遛狗", "日常", "萌宠"], ensure_ascii=False),
         "合肥·天鹅湖公园南草坪", "100m内", 31.8162, 117.2234, 3, 1, 2, 0, "3小时前", "approved", "2026-12-05 21:00:00"),
    ]
    conn.executemany(
        """INSERT INTO posts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        posts,
    )

    conn.executemany(
        "INSERT INTO post_interactions (user_id, post_id, liked, collected, liked_at) VALUES (?,?,?,?,?)",
        [
            ("u_me", "post_1", 1, 0, "2026-12-06 09:20:00"),
            ("u_me", "post_2", 0, 1, ""),
            ("u_lucky", "post_4", 1, 0, "2026-12-06 10:15:00"),
            ("u_tuanzi", "post_4", 1, 1, "2026-12-06 09:42:00"),
            ("u_naicha", "post_4", 1, 0, "2026-12-05 22:08:00"),
        ],
    )

    comments = [
        ("c_101", "post_1", None, "pet_qixi", "七喜", "male", "./assets/images/golden_park.jpg",
         "", "哈哈刚才接飞盘那只金毛就是本汪！周六下午老地方不见不散呀🎾", "12分钟前", ts),
        ("r_201", "post_1", "c_101", "pet_lucky", "柯基Lucky", "male", "./assets/images/corgi_walk.jpg",
         "七喜", "哇原来是七喜哥哥！你接飞盘太帅啦，周六带小零食分你吃~", "9分钟前", ts),
        ("c_102", "post_1", None, "pet_tuanzi", "棉花糖团子", "female", "./assets/images/puppy_party.jpg",
         "", "草坪干不干净呀？一岁小比熊能报名跟哥哥姐姐一起玩嘛~", "5分钟前", ts),
        ("c_103", "post_2", None, "pet_lucky", "柯基Lucky", "male", "./assets/images/corgi_walk.jpg",
         "", "马住！我家小短腿一看到蝴蝶就耳朵失灵，今晚就拿小肉干练起来😂", "38分钟前", ts),
    ]
    conn.executemany(
        "INSERT INTO post_comments VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        comments,
    )

    # 4. Walk Teams & Events
    walk_teams = [
        ("ev_luogang_run", "u_oreo", "", "官方联办", "周末大草坪狂欢！狗狗奔跑会", "event", "合肥",
         "骆岗公园", "合肥·骆岗公园", "骆岗中央公园锦绣草坪东区（专属围栏草坪）", 31.768, 117.302,
         "周六 14:00", 24, 50, "[]", "./assets/images/lawn_event.jpg",
         json.dumps([{"label": "周末遛狗", "style": "warm"}, {"label": "免费报名", "style": "safe"}], ensure_ascii=False),
         json.dumps(["需牵绳", "已打疫苗", "禁发情期"], ensure_ascii=False),
         "", "[]", 0, "", "none", "",
         "5000㎡ 阳光围栏草坪开放日！现场设趣味跨栏、定格召回赛与宠物鲜食试吃台，凭疫苗本入场领伴手礼。",
         "recruiting", ts),

        ("ev_indoor_small", "u_tuanzi", "", "宠友主理", "室内小型犬聚会", "event", "合肥",
         "万象汇", "合肥·天鹅湖万象汇爪爪客厅", "政务区潜山路万象汇 L1 宠物友好花园馆", 31.815, 117.226,
         "周日 15:00", 14, 20, "[]", "./assets/images/indoor_party.jpg",
         json.dumps([{"label": "室内派对", "style": "warm"}, {"label": "免费", "style": "safe"}], ensure_ascii=False),
         json.dumps(["肩高<35cm", "已打疫苗", "穿生理裤"], ensure_ascii=False),
         "", "[]", 1, "pet_qixi", "none", "",
         "专为比熊、泰迪、博美、马尔济斯、柯基幼犬准备的恒温社交局，社恐小狗也能安心交朋友~",
         "recruiting", ts),

        ("ev_cat_salon", "u_naicha", "", "达人商家", "同城喵星人梳毛交流 & 冻干盲盒局", "event", "合肥",
         "绿轴公园", "合肥·绿轴公园日落咖啡馆", "绿轴公园西门外摆阳光玻璃房", 31.812, 117.229,
         "周日 16:30", 11, 18, "[]", "./assets/images/ragdoll_sun.jpg",
         json.dumps([{"label": "猫咪专场", "style": "female"}, {"label": "免费报名", "style": "safe"}], ensure_ascii=False),
         json.dumps(["航空箱/推车", "已打疫苗", "应激评估"], ensure_ascii=False),
         "", "[]", 0, "", "none", "",
         "可带性格稳定的猫咪推车出席，也可铲屎官单人来互换主子闲置罐头冻干，资深美容师现场教开结梳毛！",
         "recruiting", ts),

        ("wt_swanlake", "u_lucky", "pet_lucky", "队长发起", "周六下午天鹅湖草坪遛狗局", "walk", "合肥",
         "合肥天鹅湖", "天鹅湖公园南草坪", "", 31.816, 117.223,
         "12月12日 周六 15:00", 5, 8,
         json.dumps(["pet_lucky", "pet_naicha", "pet_oreo", "pet_tuanzi", "pet_paofu"]),
         "", "[]",
         json.dumps(["需牵绳", "已打疫苗", "禁发情期"], ensure_ascii=False),
         "2.6 km 环湖草坪线",
         json.dumps([
             {"x": 26, "y": 24, "label": "集合草坪"},
             {"x": 75, "y": 26, "label": "阳光树林"},
             {"x": 64, "y": 74, "label": "饮水补给点"},
             {"x": 23, "y": 63, "label": "亲水栈道"},
         ], ensure_ascii=False),
         0, "", "none", "conv_team_swanlake",
         "先在南草坪自由嗅闻社交20分钟，再沿着树荫步道慢走半圈天鹅湖，队长备了折叠水碗和免洗泡沫！",
         "open", ts),

        ("wt_luogang_frisbee", "u_oreo", "pet_oreo", "队长发起", "周日傍晚骆岗公园中大型犬飞盘队", "walk", "合肥",
         "合肥骆岗公园", "骆岗中央公园萌宠专属草坪", "", 31.768, 117.302,
         "12月13日 周日 17:00", 3, 6,
         json.dumps(["pet_oreo", "pet_qixi", "pet_lucky"]),
         "", "[]",
         json.dumps(["需牵绳", "已打疫苗", "禁发情期"], ensure_ascii=False),
         "3.2 km 大草坪折返线",
         json.dumps([
             {"x": 22, "y": 30, "label": "北门草坪"},
             {"x": 72, "y": 24, "label": "飞盘投掷区"},
             {"x": 70, "y": 72, "label": "林荫休息亭"},
             {"x": 28, "y": 68, "label": "宠物饮水台"},
         ], ensure_ascii=False),
         1, "pet_qixi", "approved", "conv_team_luogang",
         "适合金毛、边牧、拉布拉多、柯基等精力旺盛选手，一起接软飞盘放电！",
         "open", ts),
    ]
    conn.executemany(
        """INSERT INTO walk_teams VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        walk_teams,
    )

    # 兴趣小组
    groups = [
        ("grp_golden", "合肥金毛微笑天使群", "合肥同城 · 品种群", 386, 42, "./assets/images/golden_park.jpg", 1,
         "conv_grp_golden", "大家冬季带金毛游泳去哪家恒温泳池烘干最干净？"),
        ("grp_corgi", "天鹅湖柯基小短腿联盟", "政务区 · 品种群", 264, 29, "./assets/images/corgi_walk.jpg", 0,
         "conv_grp_corgi", "周五晚 7 点半绿轴草坪夜光项圈局接龙啦！"),
        ("grp_cat", "合肥喵星人科学喂养 & 互助社", "合肥同城 · 猫咪群", 519, 68, "./assets/images/british_cat.jpg", 1,
         "conv_grp_cat", "节假日同小区上门喂猫实名互助登记表已更新~"),
        ("grp_small", "比熊泰迪棉花糖洗护种草群", "合肥同城 · 小型犬", 198, 18, "./assets/images/indoor_party.jpg", 0,
         "conv_grp_small", "测评了5位合肥手剪圆头超甜的美容师姐姐！"),
    ]
    conn.executemany("INSERT INTO interest_groups VALUES (?,?,?,?,?,?,?,?,?)", groups)

    # 5. Conversations & Messages
    conversations = [
        ("conv_qixi_friend", 0, "", "u_me", "pet_oreo", "u_oreo", "金毛搭子·奥利奥", "male",
         "./assets/images/golden_park.jpg", 1, "2小时前", "📅 约遛待确认：周六 14:00 骆岗公园草坪", 10),
        ("conv_naicha", 0, "", "u_me", "pet_naicha", "u_naicha", "猫咪奶茶", "female",
         "./assets/images/british_cat.jpg", 0, "昨天", "", 20),
        ("conv_lucky", 0, "", "u_me", "pet_lucky", "u_lucky", "柯基Lucky", "male",
         "./assets/images/corgi_walk.jpg", 0, "星期四", "📅 已达成约遛：天鹅湖公园南草坪", 30),
        ("conv_team_swanlake", 1, "wt_swanlake", "", "", "", "🚩 天鹅湖周六遛狗局 (5/8)", "",
         "./assets/images/corgi_walk.jpg", 0, "刚刚", "📍 集合点：12月12日 周六 15:00 天鹅湖公园南草坪", 40),
    ]
    conn.executemany("INSERT INTO conversations VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", conversations)

    messages = [
        ("im_1", "conv_qixi_friend", "u_oreo", "u_me", "them", "奥利奥", "", "walk_invite",
         "七喜哥哥！周六下午骆岗大草坪奔跑会一起组队出发呀？",
         json.dumps({"walkTime": "周六 14:00", "walkLocation": "合肥·骆岗公园锦绣草坪", "note": "七喜哥哥！周六下午骆岗大草坪奔跑会一起组队出发呀？"}, ensure_ascii=False),
         "pending", 0, "14:18"),
        ("im_2", "conv_qixi_friend", "u_oreo", "u_me", "them", "奥利奥", "", "text",
         "哈哈好呀，周末骆岗公园见！", "{}", "", 0, "2小时前"),
        ("im_3", "conv_naicha", "u_me", "u_naicha", "me", "糯米", "糯米", "text",
         "奶茶毛色也太油亮了吧！平时主食冻干喂哪一款呀？", "{}", "", 1, "昨天 16:10"),
        ("im_4", "conv_naicha", "u_naicha", "u_me", "them", "猫咪奶茶", "", "text",
         "它平时吃这个牌子的猫粮吗？我们可以周末带猫条在绿轴换着试吃~", "{}", "", 1, "昨天 16:24"),
        ("im_5", "conv_lucky", "u_lucky", "u_me", "them", "柯基Lucky", "", "location",
         "合肥·天鹅湖公园南草坪东侧树荫",
         json.dumps({"locationName": "合肥·天鹅湖公园南草坪东侧树荫", "distance": "距你约 280m"}, ensure_ascii=False),
         "", 1, "星期四 17:20"),
        ("im_6", "conv_lucky", "u_lucky", "u_me", "them", "柯基Lucky", "", "text",
         "收到，等下见！", "{}", "", 1, "星期四 17:22"),
        ("im_g1", "conv_team_swanlake", "u_lucky", "team", "them", "队长·柯基Lucky", "", "text",
         "欢迎各位毛孩子家长！周六下午气温 16℃ 大晴天，记得系好牵引绳带好水碗哦🐾", "{}", "", 1, "10:30"),
    ]
    conn.executemany("INSERT INTO messages VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", messages)

    notifications = [
        ("nl_1", "likes", "pet_lucky", "柯基Lucky", "./assets/images/corgi_walk.jpg", "赞了「七喜」的草坪接飞盘照片", "10分钟前", 1),
        ("nl_2", "likes", "pet_tuanzi", "棉花糖团子", "./assets/images/puppy_party.jpg", "收藏了你的养宠经验动态", "1小时前", 0),
        ("nf_1", "follows", "pet_oreo", "奥利奥", "./assets/images/border_collie.jpg", "边境牧羊犬 · 3岁", "25分钟前", 1),
        ("nf_2", "follows", "pet_tuanzi", "棉花糖团子", "./assets/images/puppy_party.jpg", "比熊犬 · 1岁2个月", "昨天", 0),
        ("nc_1", "comments", "pet_lucky", "柯基Lucky", "./assets/images/corgi_walk.jpg", "回复 @七喜：周六带小零食分你吃~", "9分钟前", 1),
    ]
    conn.executemany("INSERT INTO notifications VALUES (?,?,?,?,?,?,?,?)", notifications)

    walk_records = [
        ("wr_1", "u_me", "今天 08:15", "七喜", "天鹅湖公园环湖步道", 3.4, 48, json.dumps(["柯基Lucky"], ensure_ascii=False), "2026-12-06 08:15:00"),
        ("wr_2", "u_me", "12月04日 17:40", "七喜", "绿轴公园阳光大草坪", 2.8, 40, json.dumps(["奥利奥", "棉花糖团子"], ensure_ascii=False), "2026-12-04 17:40:00"),
        ("wr_3", "u_me", "12月02日 15:20", "糯米", "绿轴木栈道（宠物推车晒太阳）", 1.5, 35, json.dumps(["猫咪奶茶"], ensure_ascii=False), "2026-12-02 15:20:00"),
    ]
    conn.executemany("INSERT INTO walk_records VALUES (?,?,?,?,?,?,?,?,?)", walk_records)

    conn.execute(
        "INSERT INTO user_blacklist VALUES (?,?,?,?,?)",
        ("u_me", "u_spam_demo", "宠物粮低价批发号", "频繁发送营销广告", "2026-11-28"),
    )


def init_db(force_reset: bool = False) -> None:
    with _INIT_LOCK:
        conn = get_conn()
        try:
            if force_reset:
                tables = [
                    "safety_reports", "user_blacklist", "walk_records", "notifications",
                    "messages", "conversations", "interest_groups", "walk_teams",
                    "pet_follows", "post_interactions", "post_comments", "posts", "pets", "users",
                ]
                for t in tables:
                    conn.execute(f"DROP TABLE IF EXISTS {t};")
            conn.executescript(SCHEMA_SQL)
            # 兼容已有旧版 SQLite 数据库：检查并补齐新增字段
            conv_cols = [r["name"] for r in conn.execute("PRAGMA table_info(conversations)").fetchall()]
            if "owner_user_id" not in conv_cols:
                conn.execute("ALTER TABLE conversations ADD COLUMN owner_user_id TEXT DEFAULT 'u_me'")

            user_cols = [r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()]
            if "last_lat" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN last_lat REAL DEFAULT 31.8162")
            if "last_lng" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN last_lng REAL DEFAULT 117.2234")
            if "last_address" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN last_address TEXT DEFAULT '合肥·天鹅湖片区'")

            pi_cols = [r["name"] for r in conn.execute("PRAGMA table_info(post_interactions)").fetchall()]
            if "liked_at" not in pi_cols:
                conn.execute("ALTER TABLE post_interactions ADD COLUMN liked_at TEXT DEFAULT ''")

            cur = conn.execute("SELECT COUNT(*) AS cnt FROM users")
            if cur.fetchone()["cnt"] == 0:
                seed_initial_data(conn)
            else:
                # 若旧库已有 u_me 但缺少 post_4 样本动态，安全补齐以便展示粉丝/谁赞了我明细
                has_u_me = conn.execute("SELECT 1 FROM users WHERE id = 'u_me'").fetchone()
                has_post_4 = conn.execute("SELECT 1 FROM posts WHERE id = 'post_4'").fetchone()
                if has_u_me and not has_post_4:
                    conn.execute(
                        """INSERT INTO posts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                        (
                            "post_4", "u_me", "pet_qixi", "合肥",
                            "今天带七喜在天鹅湖草坪练习接飞盘，连着接住 8 个球开心到咧嘴笑🐶☀️ 周末下午继续约草坪跑圈呀！",
                            "images", "",
                            json.dumps(["./assets/images/golden_park.jpg", "./assets/images/lawn_event.jpg"]),
                            json.dumps(["遛狗", "日常", "萌宠"], ensure_ascii=False),
                            "合肥·天鹅湖公园南草坪", "100m内", 31.8162, 117.2234, 3, 1, 2, 0, "3小时前", "approved",
                            "2026-12-05 21:00:00",
                        ),
                    )
                    conn.executemany(
                        "INSERT OR IGNORE INTO pet_follows VALUES (?,?,?)",
                        [
                            ("u_lucky", "pet_qixi", "2026-12-06 09:15:00"),
                            ("u_oreo", "pet_qixi", "2026-12-06 08:40:00"),
                            ("u_tuanzi", "pet_qixi", "2026-12-05 21:10:00"),
                            ("u_naicha", "pet_nuomi", "2026-12-05 18:20:00"),
                        ],
                    )
                    conn.executemany(
                        "INSERT OR IGNORE INTO post_interactions (user_id, post_id, liked, collected, liked_at) VALUES (?,?,?,?,?)",
                        [
                            ("u_lucky", "post_4", 1, 0, "2026-12-06 10:15:00"),
                            ("u_tuanzi", "post_4", 1, 1, "2026-12-06 09:42:00"),
                            ("u_naicha", "post_4", 1, 0, "2026-12-05 22:08:00"),
                        ],
                    )
            conn.commit()
        finally:
            conn.close()


def get_db_stats() -> Dict[str, Any]:
    conn = get_conn()
    try:
        tables = ["users", "pets", "posts", "post_comments", "walk_teams", "messages", "walk_records"]
        counts = {}
        for t in tables:
            counts[t] = conn.execute(f"SELECT COUNT(*) AS c FROM {t}").fetchone()["c"]
        db_size_kb = round(os.path.getsize(DB_PATH) / 1024.0, 1) if os.path.exists(DB_PATH) else 0
        return {
            "engine": f"SQLite {sqlite3.sqlite_version} (WAL)",
            "dbPath": DB_PATH,
            "dbSizeKb": db_size_kb,
            "uploadsCount": storage.count_uploaded_files(),
            "counts": counts,
        }
    finally:
        conn.close()


def get_user_summary(user_id: str) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        u = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not u:
            return None
        pet_count = conn.execute("SELECT COUNT(*) AS c FROM pets WHERE user_id = ?", (user_id,)).fetchone()["c"]
        return {
            "id": u["id"],
            "openid": u["openid"],
            "nickname": u["nickname"],
            "displayId": u["display_id"],
            "avatar": u["avatar"],
            "city": u["city"],
            "activePetId": u["active_pet_id"],
            "petCount": pet_count,
            "isDeleted": bool(u["is_deleted"]),
            "lastLat": u["last_lat"] if "last_lat" in u.keys() and u["last_lat"] is not None else 31.8162,
            "lastLng": u["last_lng"] if "last_lng" in u.keys() and u["last_lng"] is not None else 117.2234,
            "lastAddress": (u["last_address"] if "last_address" in u.keys() and u["last_address"] else "") or f"{u['city']}·天鹅湖片区",
        }
    finally:
        conn.close()


def find_or_create_user_by_openid(openid: str, nickname: Optional[str] = None) -> Tuple[Dict[str, Any], bool]:
    """根据微信 openid 查找或自动注册新用户，返回 (user_summary, is_new_user)"""
    conn = get_conn()
    try:
        u = conn.execute("SELECT * FROM users WHERE openid = ?", (openid,)).fetchone()
        if u:
            uid = u["id"]
            is_new = False
        else:
            uid = f"u_{uuid.uuid4().hex[:8]}"
            display_id = str(random.randint(100000000, 999999999))
            nick = (nickname or "").strip() or f"新宠友{display_id[-4:]}"
            ts = now_str()
            conn.execute(
                """INSERT INTO users (
                    id, openid, phone, nickname, display_id, avatar, city,
                    following_count, followers_count, likes_received, active_pet_id,
                    location_granted, wx_subscribe, app_push, privacy_stranger_walk,
                    privacy_show_vaccine, poster_pet_id, poster_theme, poster_slogan,
                    is_deleted, last_lat, last_lng, last_address, created_at
                ) VALUES (?,?,?,?,?,?,?,0,0,'0','',1,1,1,1,1,'','warm','',0,31.8162,117.2234,'合肥·天鹅湖片区',?)""",
                (uid, openid, "", nick, display_id, OWNER_SVG_AVATAR, "合肥", ts),
            )
            conn.commit()
            is_new = True
        summary = get_user_summary(uid)
        return summary or {"id": uid, "openid": openid, "petCount": 0}, is_new
    finally:
        conn.close()


def fetch_bootstrap(current_user_id: str = "u_me") -> Dict[str, Any]:
    """查询并组装全量持久化业务状态，自动脱敏附近坐标并注入交互关联状态"""
    conn = get_conn()
    try:
        me_row = conn.execute("SELECT * FROM users WHERE id = ?", (current_user_id,)).fetchone()
        me_lat = float(me_row["last_lat"]) if me_row and me_row["last_lat"] is not None else 31.8162
        me_lng = float(me_row["last_lng"]) if me_row and me_row["last_lng"] is not None else 117.2234
        me_address = (me_row["last_address"] if me_row and me_row["last_address"] else "") or "合肥·天鹅湖片区"

        # 从真实关系表实时聚合当前用户的关注 / 粉丝 / 获赞总数
        real_following = conn.execute(
            "SELECT COUNT(*) AS c FROM pet_follows WHERE follower_user_id = ?",
            (current_user_id,),
        ).fetchone()["c"]
        real_followers = conn.execute(
            """SELECT COUNT(DISTINCT pf.follower_user_id) AS c
               FROM pet_follows pf
               JOIN pets pt ON pf.pet_id = pt.id
               WHERE pt.user_id = ? AND pf.follower_user_id != ?""",
            (current_user_id, current_user_id),
        ).fetchone()["c"]
        real_likes = conn.execute(
            """SELECT COUNT(*) AS c
               FROM post_interactions pi
               JOIN posts po ON pi.post_id = po.id
               WHERE po.user_id = ? AND pi.liked = 1 AND pi.user_id != ?""",
            (current_user_id, current_user_id),
        ).fetchone()["c"]

        users_rows = conn.execute("SELECT * FROM users").fetchall()
        users = []
        for u in users_rows:
            is_cur = u["id"] == current_user_id
            users.append({
                "id": u["id"],
                "openid": u["openid"],
                "phone": u["phone"],
                "nickname": u["nickname"],
                "displayId": u["display_id"],
                "avatar": u["avatar"],
                "city": u["city"],
                "following": real_following if is_cur else u["following_count"],
                "followers": real_followers if is_cur else u["followers_count"],
                "likesReceived": str(real_likes) if is_cur else u["likes_received"],
                "lastLat": u["last_lat"] if u["last_lat"] is not None else 31.8162,
                "lastLng": u["last_lng"] if u["last_lng"] is not None else 117.2234,
                "lastAddress": u["last_address"] or f"{u['city']}·天鹅湖片区",
                "created_at": u["created_at"],
            })

        followed_set = {
            r["pet_id"]
            for r in conn.execute(
                "SELECT pet_id FROM pet_follows WHERE follower_user_id = ?", (current_user_id,)
            ).fetchall()
        }

        pets = []
        for p in conn.execute("SELECT * FROM pets ORDER BY is_default DESC, created_at DESC").fetchall():
            is_mine = p["user_id"] == current_user_id
            fuzzy_lat, fuzzy_lng, _base_dist = compute_fuzzy_location(
                p["id"], p["raw_lat"], p["raw_lng"], p["fuzzy_distance_m"]
            )
            if is_mine:
                live_dist_m = 0
            else:
                calc_m = map_service.haversine_meters(me_lat, me_lng, fuzzy_lat, fuzzy_lng)
                live_dist_m = max(200, calc_m)
            pets.append({
                "id": p["id"],
                "user_id": p["user_id"],
                "name": p["name"],
                "species": p["species"],
                "breed": p["breed"],
                "gender": p["gender"],
                "ageText": p["age_text"],
                "birthday": p["birthday"],
                "tags": json.loads(p["tags"] or "[]"),
                "vaccine_verified": bool(p["vaccine_verified"]),
                "neutered": bool(p["neutered"]),
                "leash_habit": bool(p["leash_habit"]),
                "avatar": p["avatar"],
                "is_default": bool(p["is_default"]),
                "followed": p["id"] in followed_set,
                "bio": p["bio"],
                "album": json.loads(p["album_json"] or "[]"),
                "city": p["city"],
                # 仅返回模糊偏移后的安全坐标与距离，绝不暴露 raw_lat / raw_lng
                "fuzzyLat": fuzzy_lat,
                "fuzzyLng": fuzzy_lng,
                "fuzzyDistanceM": live_dist_m,
                "activeMinutesAgo": p["active_minutes_ago"],
                "isWalkingNow": bool(p["is_walking_now"]),
                "walkSpot": p["walk_spot"],
                "statusMood": p["status_mood"],
                "mapPos": {"x": p["map_x"], "y": p["map_y"]},
            })

        # 动态评论树构建
        all_comments = conn.execute(
            "SELECT * FROM post_comments ORDER BY created_at ASC, rowid ASC"
        ).fetchall()
        comments_by_post: Dict[str, List[Dict[str, Any]]] = {}
        comment_lookup: Dict[str, Dict[str, Any]] = {}

        for c in all_comments:
            if c["parent_id"] is None:
                node = {
                    "id": c["id"],
                    "pet_id": c["pet_id"],
                    "pet_name": c["pet_name"],
                    "pet_gender": c["pet_gender"],
                    "pet_avatar": c["pet_avatar"],
                    "content": c["content"],
                    "time": c["time_text"],
                    "replies": [],
                }
                comment_lookup[c["id"]] = node
                comments_by_post.setdefault(c["post_id"], []).append(node)

        for c in all_comments:
            if c["parent_id"] is not None and c["parent_id"] in comment_lookup:
                comment_lookup[c["parent_id"]]["replies"].append({
                    "id": c["id"],
                    "pet_id": c["pet_id"],
                    "pet_name": c["pet_name"],
                    "pet_gender": c["pet_gender"],
                    "reply_to": c["reply_to_name"],
                    "content": c["content"],
                    "time": c["time_text"],
                })

        interactions = {
            r["post_id"]: (bool(r["liked"]), bool(r["collected"]))
            for r in conn.execute(
                "SELECT post_id, liked, collected FROM post_interactions WHERE user_id = ?",
                (current_user_id,),
            ).fetchall()
        }

        posts = []
        for post in conn.execute("SELECT * FROM posts ORDER BY created_at DESC, rowid DESC").fetchall():
            liked, collected = interactions.get(post["id"], (False, False))
            posts.append({
                "id": post["id"],
                "user_id": post["user_id"],
                "pet_id": post["pet_id"],
                "city": post["city"],
                "feedScope": ["recommend", "follow", "hot"],
                "content": post["content"],
                "media_type": post["media_type"],
                "video_duration": post["video_duration"],
                "media_urls": json.loads(post["media_urls"] or "[]"),
                "topic_tags": json.loads(post["topic_tags"] or "[]"),
                "location_name": post["location_name"],
                "distance_text": post["distance_text"],
                "lat": post["lat"],
                "lng": post["lng"],
                "like_count": post["like_count"],
                "liked": liked,
                "collect_count": post["collect_count"],
                "collected": collected,
                "share_count": post["share_count"],
                "created_text": post["created_text"],
                "status": post["status"],
                "comments": comments_by_post.get(post["id"], []),
            })

        walk_teams = []
        for wt in conn.execute("SELECT * FROM walk_teams ORDER BY created_at DESC, rowid ASC").fetchall():
            walk_teams.append({
                "id": wt["id"],
                "creator_id": wt["creator_id"],
                "captainPetId": wt["captain_pet_id"],
                "organizerRole": wt["organizer_role"],
                "title": wt["title"],
                "type": wt["type"],
                "city": wt["city"],
                "parkName": wt["park_name"],
                "location_name": wt["location_name"],
                "detail_address": wt["detail_address"],
                "lat": wt["lat"],
                "lng": wt["lng"],
                "start_time": wt["start_time"],
                "current_members": wt["current_members"],
                "max_members": wt["max_members"],
                "memberPetIds": json.loads(wt["member_pet_ids"] or "[]"),
                "cover_url": wt["cover_url"],
                "event_tags": json.loads(wt["event_tags"] or "[]"),
                "safety_tags": json.loads(wt["safety_tags"] or "[]"),
                "routeDistanceKm": wt["route_distance_km"],
                "routeWaypoints": json.loads(wt["route_waypoints"] or "[]"),
                "joined": bool(wt["joined"]),
                "joinedPetId": wt["joined_pet_id"] or None,
                "joinState": wt["join_state"],
                "conversationId": wt["conversation_id"],
                "desc": wt["desc_note"],
                "note": wt["desc_note"],
                "status": wt["status"],
            })

        interest_groups = [
            {
                "id": g["id"],
                "name": g["name"],
                "regionTag": g["region_tag"],
                "membersCount": g["members_count"],
                "todayPosts": g["today_posts"],
                "avatar": g["avatar"],
                "joined": bool(g["joined"]),
                "conversationId": g["conversation_id"],
                "hotTopic": g["hot_topic"],
            }
            for g in conn.execute("SELECT * FROM interest_groups").fetchall()
        ]

        # 会话与消息（支持双向视角自动反转与多用户隔离）
        my_pet_ids = {p["id"] for p in pets if p["user_id"] == current_user_id}
        pets_by_user: Dict[str, List[Dict[str, Any]]] = {}
        for p in pets:
            pets_by_user.setdefault(p["user_id"], []).append(p)
        users_by_id = {u["id"]: u for u in users}

        msgs_by_conv: Dict[str, List[Dict[str, Any]]] = {}
        for m in conn.execute("SELECT * FROM messages ORDER BY rowid ASC").fetchall():
            extra = json.loads(m["extra_json"] or "{}")
            is_sender_me = (
                m["sender_id"] == current_user_id
                or m["sender_id"] in my_pet_ids
                or (m["sender_role"] == "me" and current_user_id == "u_me" and m["sender_id"] == "me")
            )
            msg_obj = {
                "id": m["id"],
                "sender": "me" if is_sender_me else "them",
                "senderName": m["sender_name"],
                "myPetName": m["my_pet_name"],
                "msg_type": m["msg_type"],
                "content": m["content"],
                "inviteStatus": m["invite_status"],
                "is_read": bool(m["is_read"]),
                "created_at": m["created_at"],
            }
            msg_obj.update(extra)
            msgs_by_conv.setdefault(m["conversation_id"], []).append(msg_obj)

        conversations = []
        for conv in conn.execute("SELECT * FROM conversations ORDER BY sort_order ASC, rowid DESC").fetchall():
            is_group = bool(conv["is_group"])
            owner_uid = conv["owner_user_id"] or "u_me"
            target_uid = conv["target_user_id"] or ""

            if not is_group and current_user_id not in (owner_uid, target_uid):
                continue

            title = conv["title"]
            avatar = conv["avatar"]
            gender = conv["gender"]
            view_target_uid = target_uid
            view_target_pet_id = conv["target_pet_id"]

            # 若当前登录用户是被邀约方（target_user_id），视角自动反转为对方（owner_user_id）
            if not is_group and current_user_id == target_uid and owner_uid != current_user_id:
                peer_user = users_by_id.get(owner_uid)
                peer_pets = pets_by_user.get(owner_uid) or []
                peer_pet = peer_pets[0] if peer_pets else None
                view_target_uid = owner_uid
                if peer_pet:
                    title = peer_pet["name"]
                    avatar = peer_pet["avatar"]
                    gender = peer_pet["gender"]
                    view_target_pet_id = peer_pet["id"]
                elif peer_user:
                    title = peer_user["nickname"]
                    avatar = peer_user["avatar"]
                    gender = ""
                    view_target_pet_id = ""

            conversations.append({
                "id": conv["id"],
                "isGroup": is_group,
                "teamId": conv["team_id"],
                "targetPetId": view_target_pet_id,
                "targetUserId": view_target_uid,
                "title": title,
                "gender": gender,
                "avatar": avatar,
                "unreadCount": conv["unread_count"],
                "updatedText": conv["updated_text"],
                "scheduleBanner": conv["schedule_banner"],
                "messages": msgs_by_conv.get(conv["id"], []),
            })

        buckets: Dict[str, List[Dict[str, Any]]] = {"likes": [], "follows": [], "comments": []}
        for n in conn.execute("SELECT * FROM notifications ORDER BY rowid ASC").fetchall():
            cat = n["category"]
            if cat in buckets:
                buckets[cat].append({
                    "id": n["id"],
                    "petId": n["pet_id"],
                    "petName": n["pet_name"],
                    "avatar": n["avatar"],
                    "action": n["detail_text"] if cat == "likes" else "",
                    "breed": n["detail_text"] if cat == "follows" else "",
                    "content": n["detail_text"] if cat == "comments" else "",
                    "time": n["time_text"],
                    "unread": bool(n["unread"]),
                })

        walk_records = [
            {
                "id": wr["id"],
                "date": wr["date_text"],
                "petName": wr["pet_name"],
                "park": wr["park"],
                "distanceKm": wr["distance_km"],
                "durationMin": wr["duration_min"],
                "buddies": json.loads(wr["buddies_json"] or "[]"),
            }
            for wr in conn.execute(
                "SELECT * FROM walk_records WHERE user_id = ? ORDER BY created_at DESC",
                (current_user_id,),
            ).fetchall()
        ]

        blacklist = [
            {
                "userId": b["blocked_user_id"],
                "nickname": b["nickname"],
                "reason": b["reason"],
                "blockedAt": b["blocked_at"],
            }
            for b in conn.execute(
                "SELECT * FROM user_blacklist WHERE user_id = ? ORDER BY blocked_at DESC",
                (current_user_id,),
            ).fetchall()
        ]

        reports = [
            {
                "id": rp["id"],
                "targetName": rp["target_name"],
                "reason": rp["reason"],
                "time": rp["created_at"],
                "status": rp["status"],
            }
            for rp in conn.execute(
                "SELECT * FROM safety_reports WHERE reporter_id = ? ORDER BY rowid DESC",
                (current_user_id,),
            ).fetchall()
        ]

        preferences = {}
        if me_row:
            preferences = {
                "currentCity": me_row["city"],
                "activePetId": me_row["active_pet_id"],
                "locationGranted": bool(me_row["location_granted"]),
                "wxSubscribeEnabled": bool(me_row["wx_subscribe"]),
                "appPushEnabled": bool(me_row["app_push"]),
                "privacyStrangerWalk": bool(me_row["privacy_stranger_walk"]),
                "privacyShowVaccine": bool(me_row["privacy_show_vaccine"]),
                "datingPosterPetId": me_row["poster_pet_id"],
                "datingPosterTheme": me_row["poster_theme"],
                "datingPosterSlogan": me_row["poster_slogan"],
                "accountDeletedDemo": bool(me_row["is_deleted"]),
                "lastLat": me_lat,
                "lastLng": me_lng,
                "lastAddress": me_address,
            }

        return {
            "currentUser": get_user_summary(current_user_id),
            "preferences": preferences,
            "users": users,
            "pets": pets,
            "posts": posts,
            "walk_teams": walk_teams,
            "interestGroups": interest_groups,
            "conversations": conversations,
            "notificationBuckets": buckets,
            "walkRecords": walk_records,
            "blacklist": blacklist,
            "reports": reports,
            "dbStats": get_db_stats(),
        }
    finally:
        conn.close()


# ---------------- 领域写操作（全部事务落盘 SQLite） ----------------

def update_preferences(user_id: str, patch: Dict[str, Any]) -> None:
    mapping = {
        "currentCity": "city",
        "activePetId": "active_pet_id",
        "locationGranted": "location_granted",
        "wxSubscribeEnabled": "wx_subscribe",
        "appPushEnabled": "app_push",
        "privacyStrangerWalk": "privacy_stranger_walk",
        "privacyShowVaccine": "privacy_show_vaccine",
        "datingPosterPetId": "poster_pet_id",
        "datingPosterTheme": "poster_theme",
        "datingPosterSlogan": "poster_slogan",
        "accountDeletedDemo": "is_deleted",
    }
    sets = []
    vals = []
    for k, col in mapping.items():
        if k in patch:
            val = patch[k]
            if isinstance(val, bool):
                val = 1 if val else 0
            sets.append(f"{col} = ?")
            vals.append(val)
    if not sets:
        return
    vals.append(user_id)
    conn = get_conn()
    try:
        conn.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", vals)
        conn.commit()
    finally:
        conn.close()


def create_pet(user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    pet_id = data.get("id") or f"pet_{int(time.time() * 1000)}"
    name = (data.get("name") or "小豆包").strip()
    species = data.get("species") or "dog"
    breed = (data.get("breed") or "柴犬").strip()
    gender = data.get("gender") or "male"
    tags = data.get("tags") or ["元气满满", "温顺亲人"]
    avatar = data.get("avatar") or "./assets/images/puppy_party.jpg"
    bio = data.get("bio") or f"大家好呀，我是刚加入爪友圈的{breed}「{name}」，多多关照！"
    ts = now_str()

    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO pets (
                id, user_id, name, species, breed, gender, age_text, birthday,
                tags, vaccine_verified, neutered, leash_habit, avatar, is_default,
                bio, album_json, city, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?,1,1,1,?,0,?,?,?,?)""",
            (
                pet_id, user_id, name, species, breed, gender, "1岁", "2025-12-01",
                json.dumps(tags, ensure_ascii=False), avatar, bio,
                json.dumps([avatar]), "合肥", ts,
            ),
        )
        conn.execute("UPDATE users SET active_pet_id = ? WHERE id = ?", (pet_id, user_id))
        conn.commit()
        return {"id": pet_id, "name": name}
    finally:
        conn.close()


def toggle_follow_pet(user_id: str, pet_id: str) -> bool:
    conn = get_conn()
    try:
        exists = conn.execute(
            "SELECT 1 FROM pet_follows WHERE follower_user_id = ? AND pet_id = ?",
            (user_id, pet_id),
        ).fetchone()
        if exists:
            conn.execute(
                "DELETE FROM pet_follows WHERE follower_user_id = ? AND pet_id = ?",
                (user_id, pet_id),
            )
            conn.execute("UPDATE users SET following_count = MAX(0, following_count - 1) WHERE id = ?", (user_id,))
            followed = False
        else:
            conn.execute(
                "INSERT INTO pet_follows VALUES (?,?,?)",
                (user_id, pet_id, now_str()),
            )
            conn.execute("UPDATE users SET following_count = following_count + 1 WHERE id = ?", (user_id,))
            followed = True
        conn.commit()
        return followed
    finally:
        conn.close()


def check_content_safety(content: str) -> Optional[str]:
    """服务端内容安全审核校验（PRD 2.6：审核不通过直接拦截提示）"""
    for word in BANNED_KEYWORDS:
        if word in content:
            return f"检测到敏感或违规风险词「{word}」，未通过服务端内容安全审核，请修改后再发布。"
    return None


def create_post(user_id: str, data: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    content = (data.get("content") or "").strip()
    if not content:
        return None, "动态内容不能为空"
    err = check_content_safety(content)
    if err:
        return None, err

    post_id = data.get("id") or f"post_{int(time.time() * 1000)}"
    pet_id = data.get("pet_id") or "pet_qixi"
    city = data.get("city") or "合肥"
    media_urls = data.get("media_urls") or ["./assets/images/lawn_event.jpg"]
    topic_tags = data.get("topic_tags") or ["日常"]
    location_name = data.get("location_name") or f"{city}·天鹅湖公园"
    ts = now_str()

    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO posts (
                id, user_id, pet_id, city, content, media_type, video_duration,
                media_urls, topic_tags, location_name, distance_text,
                like_count, collect_count, share_count, comment_count,
                created_text, status, created_at
            ) VALUES (?,?,?,?,?,'images','',?,?,?,'100m内',1,0,0,0,'刚刚','approved',?)""",
            (
                post_id, user_id, pet_id, city, content,
                json.dumps(media_urls, ensure_ascii=False),
                json.dumps(topic_tags, ensure_ascii=False),
                location_name, ts,
            ),
        )
        conn.execute(
            "INSERT OR REPLACE INTO post_interactions (user_id, post_id, liked, collected, liked_at) VALUES (?,?,1,0,?)",
            (user_id, post_id, ts),
        )
        conn.commit()
        return {"id": post_id}, None
    finally:
        conn.close()


def toggle_post_interaction(user_id: str, post_id: str, field: str) -> Dict[str, Any]:
    assert field in ("liked", "collected")
    count_col = "like_count" if field == "liked" else "collect_count"
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT liked, collected FROM post_interactions WHERE user_id = ? AND post_id = ?",
            (user_id, post_id),
        ).fetchone()
        cur_liked = row["liked"] if row else 0
        cur_collected = row["collected"] if row else 0

        if field == "liked":
            new_val = 0 if cur_liked else 1
            cur_liked = new_val
        else:
            new_val = 0 if cur_collected else 1
            cur_collected = new_val

        conn.execute(
            "INSERT OR REPLACE INTO post_interactions (user_id, post_id, liked, collected, liked_at) VALUES (?,?,?,?,?)",
            (user_id, post_id, cur_liked, cur_collected, now_str() if cur_liked else ""),
        )
        delta = 1 if new_val == 1 else -1
        conn.execute(
            f"UPDATE posts SET {count_col} = MAX(0, {count_col} + ?) WHERE id = ?",
            (delta, post_id),
        )
        conn.commit()
        updated = conn.execute(f"SELECT {count_col} AS cnt FROM posts WHERE id = ?", (post_id,)).fetchone()
        return {field: bool(new_val), "count": updated["cnt"] if updated else 0}
    finally:
        conn.close()


def increment_post_share(post_id: str) -> int:
    conn = get_conn()
    try:
        conn.execute("UPDATE posts SET share_count = share_count + 1 WHERE id = ?", (post_id,))
        conn.commit()
        row = conn.execute("SELECT share_count FROM posts WHERE id = ?", (post_id,)).fetchone()
        return row["share_count"] if row else 0
    finally:
        conn.close()


def add_post_comment(post_id: str, data: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    content = (data.get("content") or "").strip()
    if not content:
        return None, "评论内容不能为空"
    err = check_content_safety(content)
    if err:
        return None, err

    cid = data.get("id") or f"c_{int(time.time() * 1000)}"
    parent_id = data.get("parent_id") or None
    pet_id = data.get("pet_id") or "pet_qixi"
    pet_name = data.get("pet_name") or "七喜"
    pet_gender = data.get("pet_gender") or "male"
    pet_avatar = data.get("pet_avatar") or "./assets/images/golden_park.jpg"
    reply_to = data.get("reply_to_name") or ""

    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO post_comments VALUES (?,?,?,?,?,?,?,?,?,'刚刚',?)""",
            (cid, post_id, parent_id, pet_id, pet_name, pet_gender, pet_avatar, reply_to, content, now_str()),
        )
        conn.execute("UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?", (post_id,))
        conn.commit()
        return {"id": cid}, None
    finally:
        conn.close()


def create_walk_invite(sender_user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    target_pet_id = data["target_pet_id"]
    my_pet_id = data["my_pet_id"]
    walk_time = data.get("walk_time") or "今天 17:30"
    walk_location = data.get("walk_location") or "天鹅湖公园南草坪"
    note = (data.get("note") or "一起去草坪遛弯放电呀~").strip()

    conn = get_conn()
    try:
        target_pet = conn.execute("SELECT * FROM pets WHERE id = ?", (target_pet_id,)).fetchone()
        my_pet = conn.execute("SELECT * FROM pets WHERE id = ?", (my_pet_id,)).fetchone()
        target_uid = target_pet["user_id"] if target_pet else ""

        conv = conn.execute(
            """SELECT * FROM conversations
               WHERE is_group = 0
                 AND ((owner_user_id = ? AND target_user_id = ?)
                   OR (owner_user_id = ? AND target_user_id = ?))""",
            (sender_user_id, target_uid, target_uid, sender_user_id),
        ).fetchone()

        if conv:
            conv_id = conv["id"]
        else:
            conv_id = f"conv_{sender_user_id}_{target_pet_id}"
            conn.execute(
                """INSERT INTO conversations VALUES (?,0,'',?,?,?,?,?,?,1,'刚刚','',5)""",
                (
                    conv_id, sender_user_id, target_pet_id, target_uid,
                    target_pet["name"], target_pet["gender"], target_pet["avatar"],
                ),
            )

        msg_id = data.get("msg_id") or f"im_walk_{int(time.time() * 1000)}"
        extra = {"walkTime": walk_time, "walkLocation": walk_location, "note": note}
        my_pet_name = my_pet["name"] if my_pet else "毛孩子"
        conn.execute(
            """INSERT INTO messages VALUES (?,?,?,?,?,?,?,'walk_invite',?,?, 'pending', 0, ?)""",
            (
                msg_id, conv_id, sender_user_id, target_uid,
                "me", my_pet_name, my_pet_name,
                note, json.dumps(extra, ensure_ascii=False), short_time_str(),
            ),
        )
        conn.execute(
            "UPDATE conversations SET updated_text = '刚刚', unread_count = unread_count + 1 WHERE id = ?",
            (conv_id,),
        )
        conn.commit()
        return {"convId": conv_id, "msgId": msg_id}
    finally:
        conn.close()


def decide_walk_invite(conv_id: str, msg_id: str, reply: str, actor_user_id: str, active_pet_name: str) -> None:
    assert reply in ("accepted", "declined")
    conn = get_conn()
    try:
        msg = conn.execute("SELECT * FROM messages WHERE id = ?", (msg_id,)).fetchone()
        conn.execute(
            "UPDATE messages SET invite_status = ?, is_read = 1 WHERE id = ?",
            (reply, msg_id),
        )
        if reply == "accepted":
            extra = json.loads(msg["extra_json"] or "{}") if msg else {}
            banner = f"📅 已达成约遛：{extra.get('walkTime', '周末')} · {extra.get('walkLocation', '同城公园草坪')}"
            conn.execute(
                "UPDATE conversations SET schedule_banner = ?, updated_text = '刚刚' WHERE id = ?",
                (banner, conv_id),
            )
            sys_msg_id = f"im_sys_{int(time.time() * 1000)}"
            conn.execute(
                """INSERT INTO messages VALUES (?,?, ?, 'them', 'me', ?, ?, 'text', ?, '{}', '', 1, '刚刚')""",
                (
                    sys_msg_id, conv_id, actor_user_id, active_pet_name, active_pet_name,
                    "太棒啦！我已点击「接受」，日程提醒已建好，到时候带牵引绳和小零食草坪见🐾",
                ),
            )
        conn.commit()
    finally:
        conn.close()


def append_chat_message(conv_id: str, actor_user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    msg_id = data.get("id") or f"im_{int(time.time() * 1000)}"
    sender_role = data.get("sender") or "me"
    sender_id = "bot_reply" if sender_role == "them" else actor_user_id
    sender_name = data.get("senderName") or ""
    my_pet_name = data.get("myPetName") or ""
    msg_type = data.get("msg_type") or "text"
    content = data.get("content") or ""
    extra = data.get("extra") or {}

    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO messages VALUES (?,?, ?, 'them', ?, ?, ?, ?, ?, ?, '', 1, ?)""",
            (
                msg_id, conv_id, sender_id, sender_role, sender_name, my_pet_name,
                msg_type, content, json.dumps(extra, ensure_ascii=False), short_time_str(),
            ),
        )
        conn.execute("UPDATE conversations SET updated_text = '刚刚' WHERE id = ?", (conv_id,))
        conn.commit()
        return {"id": msg_id}
    finally:
        conn.close()


def mark_conversation_read(conv_id: str) -> None:
    conn = get_conn()
    try:
        conn.execute("UPDATE conversations SET unread_count = 0 WHERE id = ?", (conv_id,))
        conn.execute("UPDATE messages SET is_read = 1 WHERE conversation_id = ?", (conv_id,))
        conn.commit()
    finally:
        conn.close()


def mark_all_notifications_read(category: Optional[str] = None) -> None:
    conn = get_conn()
    try:
        if category:
            conn.execute("UPDATE notifications SET unread = 0 WHERE category = ?", (category,))
        else:
            conn.execute("UPDATE notifications SET unread = 0")
            conn.execute("UPDATE conversations SET unread_count = 0")
            conn.execute("UPDATE messages SET is_read = 1")
        conn.commit()
    finally:
        conn.close()


def toggle_event_signup(event_id: str, pet_id: str) -> Dict[str, Any]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT joined, current_members FROM walk_teams WHERE id = ?", (event_id,)).fetchone()
        if not row:
            return {"joined": False}
        new_joined = 0 if row["joined"] else 1
        delta = 1 if new_joined else -1
        conn.execute(
            """UPDATE walk_teams
               SET joined = ?, joined_pet_id = ?, current_members = MAX(0, current_members + ?)
               WHERE id = ?""",
            (new_joined, pet_id if new_joined else "", delta, event_id),
        )
        conn.commit()
        return {"joined": bool(new_joined)}
    finally:
        conn.close()


def join_interest_group(group_id: str, active_pet_name: str) -> Dict[str, Any]:
    conn = get_conn()
    try:
        grp = conn.execute("SELECT * FROM interest_groups WHERE id = ?", (group_id,)).fetchone()
        if not grp:
            return {}
        if not grp["joined"]:
            conn.execute(
                "UPDATE interest_groups SET joined = 1, members_count = members_count + 1 WHERE id = ?",
                (group_id,),
            )
        conv_id = grp["conversation_id"]
        conv = conn.execute("SELECT id FROM conversations WHERE id = ?", (conv_id,)).fetchone()
        if not conv:
            conn.execute(
                """INSERT INTO conversations VALUES (?,1,'','','','',?,'',?,0,'刚刚',?,15)""",
                (conv_id, f"🐾 {grp['name']}", grp["avatar"], f"🔥 今日群话题：{grp['hot_topic']}"),
            )
            conn.execute(
                """INSERT INTO messages VALUES (?,?, 'sys', 'all', 'them', '群主·热心宠友', '', 'text', ?, '{}', '', 1, '刚刚')""",
                (f"gm_{int(time.time()*1000)}", conv_id, f"欢迎新朋友带「{active_pet_name}」进群交流呀！"),
            )
        conn.commit()
        return {"conversationId": conv_id}
    finally:
        conn.close()


def create_walk_team(user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    team_id = data.get("id") or f"wt_{int(time.time() * 1000)}"
    conv_id = f"conv_{team_id}"
    captain_pet_id = data.get("captainPetId") or "pet_qixi"
    captain_pet_name = data.get("captainPetName") or "七喜"
    captain_avatar = data.get("captainAvatar") or "./assets/images/golden_park.jpg"
    title = (data.get("title") or "同城草坪遛宠局").strip()
    park = data.get("location_name") or "天鹅湖公园南草坪"
    park_short = park.split("公园")[0] + "公园"
    start_time = data.get("start_time") or "周日 16:00"
    max_members = int(data.get("max_members") or 8)
    safety_tags = data.get("safety_tags") or ["需牵绳", "已打疫苗"]
    waypoints = [
        {"x": 24, "y": 28, "label": "草坪集合点"},
        {"x": 74, "y": 25, "label": "树荫慢走道"},
        {"x": 68, "y": 72, "label": "饮水休整点"},
        {"x": 26, "y": 66, "label": "自由嗅闻区"},
    ]

    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO walk_teams (
                id, creator_id, captain_pet_id, organizer_role, title, type, city,
                park_name, location_name, start_time, current_members, max_members,
                member_pet_ids, safety_tags, route_distance_km, route_waypoints,
                joined, joined_pet_id, join_state, conversation_id, desc_note, status, created_at
            ) VALUES (?,?,?,'队长发起',?,'walk',?,?,?,?,1,?,?,?,?,?,1,?,'approved',?,?, 'open', ?)""",
            (
                team_id, user_id, captain_pet_id, title, data.get("city") or "合肥",
                park_short, park, start_time, max_members,
                json.dumps([captain_pet_id]),
                json.dumps(safety_tags, ensure_ascii=False),
                "2.8 km 阳光环草坪线",
                json.dumps(waypoints, ensure_ascii=False),
                captain_pet_id, conv_id,
                f"队长「{captain_pet_name}」发起的同城遛宠局，欢迎遵守牵绳礼仪的毛孩子加入！",
                now_str(),
            ),
        )
        conn.execute(
            """INSERT INTO conversations VALUES (?,1,?,'','','',?,'',?,0,'刚刚',?,8)""",
            (conv_id, team_id, f"🚩 {title}", captain_avatar, f"📍 {start_time} · {park}"),
        )
        conn.execute(
            """INSERT INTO messages VALUES (?,?, 'sys', 'all', 'them', '组队小助手', '', 'text', ?, '{}', '', 1, '刚刚')""",
            (f"tm_{int(time.time()*1000)}", conv_id, "队伍群聊已在数据库创建就绪，出发前记得带好牵引绳与饮水哦🐾"),
        )
        conn.commit()
        return {"id": team_id, "conversationId": conv_id}
    finally:
        conn.close()


def update_walk_team_join(team_id: str, pet_id: str, new_state: str) -> Dict[str, Any]:
    assert new_state in ("pending", "approved")
    conn = get_conn()
    try:
        team = conn.execute("SELECT * FROM walk_teams WHERE id = ?", (team_id,)).fetchone()
        if not team:
            return {}
        members = json.loads(team["member_pet_ids"] or "[]")
        if new_state == "approved" and pet_id not in members:
            members.append(pet_id)
        conn.execute(
            """UPDATE walk_teams
               SET join_state = ?, joined = ?, member_pet_ids = ?, current_members = ?
               WHERE id = ?""",
            (
                new_state,
                1 if new_state == "approved" else 0,
                json.dumps(members),
                len(members),
                team_id,
            ),
        )
        conn.commit()
        return {"joinState": new_state, "memberPetIds": members}
    finally:
        conn.close()


def add_walk_record(user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    rec_id = data.get("id") or f"wr_{int(time.time() * 1000)}"
    pet_name = data.get("petName") or "七喜"
    park = data.get("park") or "合肥·天鹅湖阳光草坪"
    dist = float(data.get("distanceKm") or 2.5)
    dur = int(data.get("durationMin") or 36)
    buddies = data.get("buddies") or ["同城偶遇宠友"]
    date_text = datetime.now().strftime("%m月%d日 %H:%M")

    conn = get_conn()
    try:
        conn.execute(
            "INSERT INTO walk_records VALUES (?,?,?,?,?,?,?,?,?)",
            (rec_id, user_id, date_text, pet_name, park, dist, dur, json.dumps(buddies, ensure_ascii=False), now_str()),
        )
        conn.commit()
        return {"id": rec_id, "date": date_text}
    finally:
        conn.close()


def add_blacklist_entry(user_id: str, blocked_uid: str, nickname: str, reason: str = "主动拉黑屏蔽") -> None:
    conn = get_conn()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO user_blacklist VALUES (?,?,?,?,?)",
            (user_id, blocked_uid, nickname, reason, datetime.now().strftime("%Y-%m-%d")),
        )
        conn.commit()
    finally:
        conn.close()


def remove_blacklist_entry(user_id: str, blocked_uid: str) -> None:
    conn = get_conn()
    try:
        conn.execute(
            "DELETE FROM user_blacklist WHERE user_id = ? AND blocked_user_id = ?",
            (user_id, blocked_uid),
        )
        conn.commit()
    finally:
        conn.close()


def add_safety_report(user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    rp_id = f"rp_{int(time.time() * 1000)}"
    target_uid = data.get("targetUid") or ""
    target_name = data.get("targetName") or "违规对象"
    reason = data.get("reason") or "违规内容"
    note = data.get("note") or ""
    t_str = datetime.now().strftime("%m-%d %H:%M")

    conn = get_conn()
    try:
        conn.execute(
            "INSERT INTO safety_reports VALUES (?,?,?,?,?,?,'受理核查中',?)",
            (rp_id, user_id, target_uid, target_name, reason, note, t_str),
        )
        conn.commit()
        return {"id": rp_id, "time": t_str}
    finally:
        conn.close()


def update_user_location(
    user_id: str,
    lat: float,
    lng: float,
    city: Optional[str] = None,
    address: Optional[str] = None,
) -> Dict[str, Any]:
    """更新用户实时定位坐标与解析地址，同时刷新名下宠物的内部基准坐标"""
    lat_f = float(lat)
    lng_f = float(lng)
    geo = map_service.reverse_geocode(lat_f, lng_f)
    resolved_city = (city or "").strip() or geo.get("city") or "合肥"
    resolved_addr = (address or "").strip() or geo.get("address") or f"{resolved_city}·当前位置"

    conn = get_conn()
    try:
        conn.execute(
            """UPDATE users
               SET last_lat = ?, last_lng = ?, last_address = ?, city = ?
               WHERE id = ?""",
            (lat_f, lng_f, resolved_addr, resolved_city, user_id),
        )
        conn.execute(
            "UPDATE pets SET raw_lat = ?, raw_lng = ?, city = ? WHERE user_id = ?",
            (lat_f, lng_f, resolved_city, user_id),
        )
        conn.commit()
    finally:
        conn.close()

    geo["city"] = resolved_city
    geo["address"] = resolved_addr
    return geo


def update_user_profile(user_id: str, data: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """修改用户头像、昵称或城市（支持真实图片上传路径）"""
    sets: List[str] = []
    vals: List[Any] = []

    if "nickname" in data and data["nickname"] is not None:
        nick = str(data["nickname"]).strip()
        if not nick:
            return None, "昵称不能为空"
        if len(nick) > 24:
            return None, "昵称不能超过 24 个字符"
        err = check_content_safety(nick)
        if err:
            return None, err
        sets.append("nickname = ?")
        vals.append(nick)

    if "avatar" in data and data["avatar"]:
        sets.append("avatar = ?")
        vals.append(str(data["avatar"]).strip())

    if "city" in data and data["city"]:
        sets.append("city = ?")
        vals.append(str(data["city"]).strip())

    if not sets:
        return get_user_summary(user_id), None

    vals.append(user_id)
    conn = get_conn()
    try:
        conn.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", vals)
        conn.commit()
    finally:
        conn.close()

    return get_user_summary(user_id), None


def update_pet_profile(
    user_id: str, pet_id: str, data: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    """修改名下宠物的头像与基础资料，校验归属权防止越权修改"""
    conn = get_conn()
    try:
        pet = conn.execute("SELECT * FROM pets WHERE id = ?", (pet_id,)).fetchone()
        if not pet:
            return None, "宠物档案不存在", 404
        if pet["user_id"] != user_id:
            return None, "无权修改他人宠物档案", 403

        sets: List[str] = []
        vals: List[Any] = []

        if "name" in data and data["name"] is not None:
            name = str(data["name"]).strip()
            if not name:
                return None, "宠物昵称不能为空", 400
            err = check_content_safety(name)
            if err:
                return None, err, 422
            sets.append("name = ?")
            vals.append(name)

        if "breed" in data and data["breed"] is not None:
            breed = str(data["breed"]).strip()
            if breed:
                sets.append("breed = ?")
                vals.append(breed)

        if "bio" in data and data["bio"] is not None:
            bio = str(data["bio"]).strip()
            err = check_content_safety(bio)
            if err:
                return None, err, 422
            sets.append("bio = ?")
            vals.append(bio)

        if "tags" in data and isinstance(data["tags"], list):
            sets.append("tags = ?")
            vals.append(json.dumps(data["tags"][:5], ensure_ascii=False))

        if "avatar" in data and data["avatar"]:
            new_av = str(data["avatar"]).strip()
            sets.append("avatar = ?")
            vals.append(new_av)
            album = json.loads(pet["album_json"] or "[]")
            if new_av not in album:
                album.insert(0, new_av)
                sets.append("album_json = ?")
                vals.append(json.dumps(album[:12], ensure_ascii=False))

        if sets:
            vals.append(pet_id)
            conn.execute(f"UPDATE pets SET {', '.join(sets)} WHERE id = ?", vals)
            conn.commit()

        updated = conn.execute("SELECT * FROM pets WHERE id = ?", (pet_id,)).fetchone()
        return {
            "id": updated["id"],
            "name": updated["name"],
            "breed": updated["breed"],
            "avatar": updated["avatar"],
            "bio": updated["bio"],
            "tags": json.loads(updated["tags"] or "[]"),
            "album": json.loads(updated["album_json"] or "[]"),
        }, None, 200
    finally:
        conn.close()


def get_social_details(user_id: str) -> Dict[str, Any]:
    """查询当前用户的「我的关注」「我的粉丝」「谁赞了我」真实 SQLite 明细"""
    conn = get_conn()
    try:
        # 1. 我的关注（我关注的宠物）
        following_rows = conn.execute(
            """SELECT pf.pet_id, pf.created_at AS followed_at,
                      p.name AS pet_name, p.avatar AS pet_avatar, p.breed, p.gender, p.age_text,
                      p.user_id AS owner_id, u.nickname AS owner_name
               FROM pet_follows pf
               JOIN pets p ON pf.pet_id = p.id
               JOIN users u ON p.user_id = u.id
               WHERE pf.follower_user_id = ?
               ORDER BY pf.created_at DESC""",
            (user_id,),
        ).fetchall()

        my_followed_pet_ids = {r["pet_id"] for r in following_rows}
        following = [
            {
                "petId": r["pet_id"],
                "petName": r["pet_name"],
                "petAvatar": r["pet_avatar"],
                "breed": r["breed"],
                "gender": r["gender"],
                "ageText": r["age_text"],
                "ownerId": r["owner_id"],
                "ownerName": r["owner_name"],
                "followedAt": (r["followed_at"] or "")[:16],
                "followed": True,
            }
            for r in following_rows
        ]

        primary_pet_by_user: Dict[str, sqlite3.Row] = {}
        for pr in conn.execute("SELECT * FROM pets ORDER BY is_default DESC, created_at ASC").fetchall():
            if pr["user_id"] not in primary_pet_by_user:
                primary_pet_by_user[pr["user_id"]] = pr

        # 2. 我的粉丝（关注了我名下宠物的其他用户）
        follower_rows = conn.execute(
            """SELECT pf.follower_user_id, pf.created_at AS followed_at,
                      my_p.name AS target_my_pet_name,
                      fu.nickname, fu.avatar
               FROM pet_follows pf
               JOIN pets my_p ON pf.pet_id = my_p.id
               JOIN users fu ON pf.follower_user_id = fu.id
               WHERE my_p.user_id = ? AND pf.follower_user_id != ?
               ORDER BY pf.created_at DESC""",
            (user_id, user_id),
        ).fetchall()

        seen_followers = set()
        followers = []
        for r in follower_rows:
            fuid = r["follower_user_id"]
            if fuid in seen_followers:
                continue
            seen_followers.add(fuid)
            fpet = primary_pet_by_user.get(fuid)
            fpet_id = fpet["id"] if fpet else ""
            followers.append({
                "userId": fuid,
                "nickname": r["nickname"],
                "avatar": r["avatar"],
                "petId": fpet_id,
                "petName": fpet["name"] if fpet else r["nickname"],
                "petAvatar": fpet["avatar"] if fpet else r["avatar"],
                "breed": fpet["breed"] if fpet else "同城宠友",
                "gender": fpet["gender"] if fpet else "",
                "targetMyPetName": r["target_my_pet_name"],
                "followedAt": (r["followed_at"] or "")[:16],
                "isMutual": bool(fpet_id and fpet_id in my_followed_pet_ids),
            })

        # 3. 谁赞了我（点赞了我发布的动态的其他用户）
        like_rows = conn.execute(
            """SELECT pi.user_id AS liker_uid, pi.post_id, pi.liked_at,
                      po.content AS post_content, po.media_urls AS post_media,
                      lu.nickname AS liker_nick, lu.avatar AS liker_avatar
               FROM post_interactions pi
               JOIN posts po ON pi.post_id = po.id
               JOIN users lu ON pi.user_id = lu.id
               WHERE po.user_id = ? AND pi.liked = 1 AND pi.user_id != ?
               ORDER BY pi.liked_at DESC, pi.rowid DESC""",
            (user_id, user_id),
        ).fetchall()

        likes_received = []
        for r in like_rows:
            luid = r["liker_uid"]
            lpet = primary_pet_by_user.get(luid)
            media = json.loads(r["post_media"] or "[]")
            snippet = (r["post_content"] or "").strip()
            if len(snippet) > 36:
                snippet = snippet[:36] + "…"
            likes_received.append({
                "id": f"like_{luid}_{r['post_id']}",
                "postId": r["post_id"],
                "postSnippet": snippet,
                "postThumb": media[0] if media else "./assets/images/golden_park.jpg",
                "likerUserId": luid,
                "likerNickname": r["liker_nick"],
                "likerAvatar": r["liker_avatar"],
                "likerPetId": lpet["id"] if lpet else "",
                "likerPetName": lpet["name"] if lpet else r["liker_nick"],
                "likerPetAvatar": lpet["avatar"] if lpet else r["liker_avatar"],
                "likerPetGender": lpet["gender"] if lpet else "",
                "likedAt": (r["liked_at"] or "刚刚")[:16],
            })

        return {
            "following": following,
            "followers": followers,
            "likesReceived": likes_received,
            "counts": {
                "following": len(following),
                "followers": len(followers),
                "likesReceived": len(likes_received),
            },
        }
    finally:
        conn.close()


def create_event(user_id: str, data: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """创建同城宠友活动并写入 SQLite walk_teams(type='event')"""
    title = (data.get("title") or "").strip()
    if not title:
        return None, "活动标题不能为空"
    desc_note = (data.get("desc") or data.get("note") or "").strip()
    err = check_content_safety(f"{title} {desc_note}")
    if err:
        return None, err

    ev_id = data.get("id") or f"ev_{int(time.time() * 1000)}"
    city = (data.get("city") or "合肥").strip()
    location_name = (data.get("location_name") or f"{city}·天鹅湖公园南草坪").strip()
    detail_address = (data.get("detail_address") or location_name).strip()
    lat = float(data.get("lat") or 31.8162)
    lng = float(data.get("lng") or 117.2234)
    start_time = (data.get("start_time") or "本周六 15:00").strip()
    max_members = max(2, min(200, int(data.get("max_members") or 20)))
    cover_url = (data.get("cover_url") or "./assets/images/lawn_event.jpg").strip()
    category_tag = (data.get("category_tag") or "周末遛狗").strip()
    fee_tag = (data.get("fee_tag") or "免费报名").strip()
    event_tags = data.get("event_tags") or [
        {"label": category_tag, "style": "warm"},
        {"label": fee_tag, "style": "safe"},
    ]
    safety_tags = data.get("safety_tags") or ["需牵绳", "已打疫苗"]
    joined_pet_id = (data.get("petId") or "").strip()
    if not desc_note:
        desc_note = f"同城宠友发起的线下萌宠聚会，地点位于{location_name}，欢迎遵守文明牵绳礼仪的家长带毛孩子一起玩！"
    ts = now_str()

    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO walk_teams (
                id, creator_id, captain_pet_id, organizer_role, title, type, city,
                park_name, location_name, detail_address, lat, lng, start_time,
                current_members, max_members, member_pet_ids, cover_url, event_tags,
                safety_tags, route_distance_km, route_waypoints, joined, joined_pet_id,
                join_state, conversation_id, desc_note, status, created_at
            ) VALUES (?,?,?,'宠友发起',?,'event',?,?,?,?,?,?,?,1,?,'[]',?,?,?,'','[]',1,?,'none','',?,'recruiting',?)""",
            (
                ev_id, user_id, joined_pet_id, title, city,
                location_name, location_name, detail_address, lat, lng, start_time,
                max_members, cover_url,
                json.dumps(event_tags, ensure_ascii=False),
                json.dumps(safety_tags, ensure_ascii=False),
                joined_pet_id, desc_note, ts,
            ),
        )
        conn.commit()
        return {
            "id": ev_id,
            "creator_id": user_id,
            "organizerRole": "宠友发起",
            "title": title,
            "type": "event",
            "city": city,
            "location_name": location_name,
            "detail_address": detail_address,
            "lat": lat,
            "lng": lng,
            "start_time": start_time,
            "current_members": 1,
            "max_members": max_members,
            "cover_url": cover_url,
            "event_tags": event_tags,
            "safety_tags": safety_tags,
            "joined": True,
            "desc": desc_note,
            "status": "recruiting",
        }, None
    finally:
        conn.close()


def create_interest_group(user_id: str, data: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """创建同城兴趣小组，并同步在 conversations / messages 中开通专属群聊"""
    name = (data.get("name") or "").strip()
    if not name:
        return None, "小组名称不能为空"
    hot_topic = (data.get("hotTopic") or data.get("hot_topic") or "欢迎同城毛孩子家长入群交流约遛~").strip()
    region_tag = (data.get("regionTag") or data.get("region_tag") or "合肥同城 · 品种群").strip()
    err = check_content_safety(f"{name} {region_tag} {hot_topic}")
    if err:
        return None, err

    grp_id = data.get("id") or f"grp_{int(time.time() * 1000)}"
    conv_id = f"conv_{grp_id}"
    avatar = (data.get("avatar") or "./assets/images/golden_park.jpg").strip()
    creator_pet_name = (data.get("activePetName") or "群主").strip()

    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO interest_groups (
                id, name, region_tag, members_count, today_posts, avatar, joined, conversation_id, hot_topic
            ) VALUES (?,?,?,1,1,?,1,?,?)""",
            (grp_id, name, region_tag, avatar, conv_id, hot_topic),
        )
        conn.execute(
            """INSERT INTO conversations (
                id, is_group, team_id, owner_user_id, target_pet_id, target_user_id,
                title, gender, avatar, unread_count, updated_text, schedule_banner, sort_order
            ) VALUES (?,1,'',?,'','',?,'',?,0,'刚刚',?,12)""",
            (conv_id, user_id, f"🐾 {name}", avatar, f"🔥 今日群话题：{hot_topic}"),
        )
        conn.execute(
            """INSERT INTO messages VALUES (?,?, 'sys', 'all', 'them', '群主·热心宠友', '', 'text', ?, '{}', '', 1, '刚刚')""",
            (
                f"gm_{int(time.time() * 1000)}",
                conv_id,
                f"欢迎加入「{name}」！群主「{creator_pet_name}」已开启首期话题：{hot_topic}",
            ),
        )
        conn.commit()
        return {
            "group": {
                "id": grp_id,
                "name": name,
                "regionTag": region_tag,
                "membersCount": 1,
                "todayPosts": 1,
                "avatar": avatar,
                "joined": True,
                "conversationId": conv_id,
                "hotTopic": hot_topic,
            },
            "conversationId": conv_id,
        }, None
    finally:
        conn.close()
