#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
爪友圈 (PawCircle) — 腾讯地图 LBS WebService API 封装与离线距离兜底服务
支持：
  - 真实调用腾讯位置服务逆地址解析（geocoder/v1）与周边公园 POI 检索（place/v1/search）
  - 环境变量 TENCENT_MAP_KEY 未配置或离线开发时，自动使用精确 Haversine 球面公式 + 合肥宠物友好公园库平滑兜底
"""

import json
import math
import os
import urllib.parse
import urllib.request
from typing import Any, Dict, List

TENCENT_MAP_KEY = os.environ.get("TENCENT_MAP_KEY", "").strip()

DEFAULT_PARKS: List[Dict[str, Any]] = [
    {
        "id": "park_1",
        "name": "天鹅湖公园南草坪",
        "address": "合肥市蜀山区政务区潜山路与祁门路交口南侧",
        "tag": "视野开阔 · 饮水点近",
        "lat": 31.8162,
        "lng": 117.2234,
    },
    {
        "id": "park_2",
        "name": "绿轴公园阳光大草坪",
        "address": "合肥市蜀山区政务区怀宁路与高河东路交口",
        "tag": "树荫充足 · 适合中小犬",
        "lat": 31.8125,
        "lng": 117.2285,
    },
    {
        "id": "park_3",
        "name": "骆岗中央公园萌宠乐园",
        "address": "合肥市包河区锦绣大道与庐州大道交口北侧",
        "tag": "专属围栏 · 飞盘圣地",
        "lat": 31.7685,
        "lng": 117.3021,
    },
    {
        "id": "park_4",
        "name": "翡翠湖迎宾草坪",
        "address": "合肥市蜀山区经开区翡翠路与容成路交口",
        "tag": "环湖步道 · 傍晚凉爽",
        "lat": 31.7824,
        "lng": 117.2055,
    },
    {
        "id": "park_5",
        "name": "天鹅湖万象城宠物友好街区",
        "address": "合肥市蜀山区政务区潜山路111号",
        "tag": "夜间照明 · 饮水补给方便",
        "lat": 31.8109,
        "lng": 117.2188,
    },
]


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    """使用 Haversine 球面三角公式计算两点间精确距离（单位：米）"""
    r = 6371000.0
    phi1 = math.radians(float(lat1))
    phi2 = math.radians(float(lat2))
    dphi = math.radians(float(lat2) - float(lat1))
    dlambda = math.radians(float(lng2) - float(lng1))
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * (math.sin(dlambda / 2.0) ** 2)
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return int(round(r * c))


def format_distance(meters: int) -> str:
    if meters < 1000:
        return f"{meters}m"
    return f"{meters / 1000.0:.1f}km"


def _http_get_json(url: str, timeout: float = 4.0) -> Dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": "PawCircle/2.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def reverse_geocode(lat: float, lng: float) -> Dict[str, Any]:
    """腾讯地图逆地址解析，未配置 Key 时使用本地地标坐标匹配兜底"""
    lat = float(lat)
    lng = float(lng)

    if TENCENT_MAP_KEY:
        try:
            url = (
                "https://apis.map.qq.com/ws/geocoder/v1/"
                f"?location={lat},{lng}&key={urllib.parse.quote(TENCENT_MAP_KEY)}&get_poi=1"
            )
            data = _http_get_json(url)
            if data.get("status") == 0:
                res = data.get("result") or {}
                comp = res.get("address_component") or {}
                city = (comp.get("city") or "合肥").rstrip("市")
                district = comp.get("district") or ""
                pois = res.get("pois") or []
                recommend = (pois[0].get("title") if pois else "") or res.get("formatted_addresses", {}).get("recommend") or res.get("address") or ""
                return {
                    "ok": True,
                    "city": city,
                    "district": district,
                    "address": res.get("address") or f"{city}·{district}",
                    "recommendSpot": recommend,
                    "lat": lat,
                    "lng": lng,
                    "provider": "tencent_lbs",
                    "hasTencentKey": True,
                }
        except Exception:
            pass

    # 本地兜底：匹配最近地标
    nearest = min(
        DEFAULT_PARKS,
        key=lambda p: haversine_meters(lat, lng, p["lat"], p["lng"]),
    )
    nearest_dist = haversine_meters(lat, lng, nearest["lat"], nearest["lng"])
    if nearest_dist <= 30000:
        city = "合肥"
        district = "包河区" if "骆岗" in nearest["name"] else "蜀山区"
        spot = nearest["name"]
        address = f"合肥·{district}（距{spot}约{format_distance(nearest_dist)}）"
    else:
        city = "定位位置"
        district = "当前定位"
        spot = f"实时定位 ({lat:.4f}, {lng:.4f})"
        address = spot

    return {
        "ok": True,
        "city": city,
        "district": district,
        "address": address,
        "recommendSpot": spot,
        "lat": lat,
        "lng": lng,
        "provider": "tencent_map_local_fallback",
        "hasTencentKey": bool(TENCENT_MAP_KEY),
    }


def search_nearby_parks(lat: float, lng: float, keyword: str = "公园") -> Dict[str, Any]:
    """基于腾讯地图周边 POI 检索附近可遛宠公园与实时距离"""
    lat = float(lat)
    lng = float(lng)
    kw = (keyword or "公园").strip() or "公园"

    if TENCENT_MAP_KEY:
        try:
            params = urllib.parse.urlencode({
                "keyword": kw,
                "boundary": f"nearby({lat},{lng},5000)",
                "page_size": 6,
                "orderby": "_distance",
                "key": TENCENT_MAP_KEY,
            })
            url = f"https://apis.map.qq.com/ws/place/v1/search?{params}"
            data = _http_get_json(url)
            if data.get("status") == 0:
                items = []
                for idx, poi in enumerate(data.get("data") or []):
                    loc = poi.get("location") or {}
                    p_lat = float(loc.get("lat") or lat)
                    p_lng = float(loc.get("lng") or lng)
                    dist_m = int(round(poi.get("_distance") or haversine_meters(lat, lng, p_lat, p_lng)))
                    items.append({
                        "id": f"tx_poi_{idx + 1}",
                        "name": poi.get("title") or "附近公园",
                        "address": poi.get("address") or "",
                        "tag": poi.get("category") or "腾讯地图 POI",
                        "lat": p_lat,
                        "lng": p_lng,
                        "distanceM": dist_m,
                        "distance": format_distance(dist_m),
                    })
                if items:
                    return {
                        "ok": True,
                        "provider": "tencent_lbs",
                        "parks": items,
                    }
        except Exception:
            pass

    parks = []
    for p in DEFAULT_PARKS:
        dist_m = haversine_meters(lat, lng, p["lat"], p["lng"])
        parks.append({
            "id": p["id"],
            "name": p["name"],
            "address": p["address"],
            "tag": p["tag"],
            "lat": p["lat"],
            "lng": p["lng"],
            "distanceM": dist_m,
            "distance": format_distance(dist_m),
        })
    parks.sort(key=lambda x: x["distanceM"])
    return {
        "ok": True,
        "provider": "tencent_map_local_fallback",
        "parks": parks,
    }
