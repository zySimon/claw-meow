#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
爪友圈 (PawCircle) — 认证鉴权与微信官方接口封装模块
纯 Python 标准库实现：
  1. HS256 JWT 签发与校验（零第三方依赖）
  2. 微信 code2Session 换取 openid（配置 WX_APPID/WX_SECRET 时走官方接口，未配置时走本地开发测试号通道）
  3. 微信官方内容安全 API（msgSecCheck / mediaCheckAsync）预埋与自动降级
"""

import base64
import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Dict, Optional, Tuple

JWT_SECRET = os.environ.get("JWT_SECRET", "zyq_pawcircle_dev_secret_change_in_prod_2026")
DEFAULT_JWT_TTL = 7 * 86400

WX_APPID = os.environ.get("WX_APPID", "").strip()
WX_SECRET = os.environ.get("WX_SECRET", "").strip()

_WX_TOKEN_CACHE: Dict[str, Any] = {"token": "", "expires_at": 0.0}

DEV_OPENID_MAP = {
    "u_me": "wx_987654321",
    "u_lucky": "wx_102",
    "u_naicha": "wx_103",
}


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(s: str) -> bytes:
    pad = "=" * ((4 - len(s) % 4) % 4)
    return base64.urlsafe_b64decode((s + pad).encode("ascii"))


def issue_jwt(uid: str, openid: str, ttl_seconds: int = DEFAULT_JWT_TTL) -> str:
    """签发标准 HS256 JWT Token"""
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "uid": uid,
        "openid": openid,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def verify_jwt(token: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """校验 HS256 JWT 签名与有效期"""
    if not token or not isinstance(token, str):
        return None, "缺少认证令牌"
    parts = token.strip().split(".")
    if len(parts) != 3:
        return None, "令牌格式无效"

    h_b64, p_b64, s_b64 = parts
    try:
        header = json.loads(_b64url_decode(h_b64).decode("utf-8"))
        if header.get("alg") != "HS256":
            return None, "不支持的签名算法"
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        expected_sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(s_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None, "令牌签名校验失败"
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
    except Exception:
        return None, "令牌解析失败"

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or exp <= time.time():
        return None, "令牌已过期，请重新登录"
    if not payload.get("uid"):
        return None, "令牌缺少用户标识"
    return payload, None


def extract_bearer_token(headers: Any) -> Optional[str]:
    """从 HTTP Header 提取 Bearer Token"""
    auth_header = ""
    if headers is not None:
        auth_header = headers.get("Authorization") or headers.get("authorization") or ""
    auth_header = auth_header.strip()
    if auth_header.lower().startswith("bearer "):
        tok = auth_header[7:].strip()
        return tok or None
    return None


def wx_code2session(code: str, dev_account: Optional[str] = None) -> Tuple[Optional[str], str, Optional[str]]:
    """
    微信 code2Session 换取 openid：
    - 若配置了 WX_APPID 与 WX_SECRET 且未传 dev_account，调用微信官方 sns/jscode2session
    - 本地测试号模式：映射 dev_account 到预设测试 openid 或随机生成新 openid
    """
    if WX_APPID and WX_SECRET and not dev_account:
        if not code:
            return None, "wechat_prod", "缺少微信登录 code"
        qs = urllib.parse.urlencode({
            "appid": WX_APPID,
            "secret": WX_SECRET,
            "js_code": code,
            "grant_type": "authorization_code",
        })
        url = f"https://api.weixin.qq.com/sns/jscode2session?{qs}"
        try:
            with urllib.request.urlopen(url, timeout=5) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            if data.get("openid"):
                return data["openid"], "wechat_prod", None
            return None, "wechat_prod", data.get("errmsg") or "微信 code2Session 失败"
        except Exception as exc:
            return None, "wechat_prod", f"微信接口请求异常: {exc}"

    # 本地开发 / 测试号通道
    if dev_account == "new":
        return f"wx_new_{uuid.uuid4().hex[:10]}", "dev_local", None
    if dev_account in DEV_OPENID_MAP:
        return DEV_OPENID_MAP[dev_account], "dev_local", None
    return DEV_OPENID_MAP["u_me"], "dev_local", None


def wx_get_access_token() -> Optional[str]:
    """获取并缓存微信接口调用凭据 access_token"""
    if not (WX_APPID and WX_SECRET):
        return None
    now = time.time()
    if _WX_TOKEN_CACHE["token"] and _WX_TOKEN_CACHE["expires_at"] > now + 60:
        return _WX_TOKEN_CACHE["token"]
    qs = urllib.parse.urlencode({
        "grant_type": "client_credential",
        "appid": WX_APPID,
        "secret": WX_SECRET,
    })
    url = f"https://api.weixin.qq.com/cgi-bin/token?{qs}"
    try:
        with urllib.request.urlopen(url, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        tok = data.get("access_token")
        if tok:
            _WX_TOKEN_CACHE["token"] = tok
            _WX_TOKEN_CACHE["expires_at"] = now + int(data.get("expires_in") or 7200)
            return tok
    except Exception:
        pass
    return None


def wx_msg_sec_check(openid: str, content: str) -> Optional[str]:
    """
    微信官方文本内容安全检查 wxa/msg_sec_check (version 2)：
    未配置 WX_APPID/WX_SECRET 时返回 None，交由本地词库兜底。
    """
    token = wx_get_access_token()
    if not token or not openid:
        return None
    url = f"https://api.weixin.qq.com/wxa/msg_sec_check?access_token={urllib.parse.quote(token)}"
    payload = json.dumps({
        "content": content,
        "version": 2,
        "scene": 3,
        "openid": openid,
    }, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            res = json.loads(resp.read().decode("utf-8"))
        suggest = (res.get("result") or {}).get("suggest")
        if suggest in ("risky", "review"):
            return "内容未通过微信官方内容安全审核，请调整后再发布"
    except Exception:
        pass
    return None


def wx_media_check_async(openid: str, media_url: str, media_type: int = 2) -> Dict[str, Any]:
    """
    微信官方多媒体异步内容安全检测 wxa/media_check_async：
    media_type: 1=音频, 2=图片
    """
    token = wx_get_access_token()
    if not token or not openid or not media_url.startswith("http"):
        return {"checked": "local_passthrough"}
    url = f"https://api.weixin.qq.com/wxa/media_check_async?access_token={urllib.parse.quote(token)}"
    payload = json.dumps({
        "media_url": media_url,
        "media_type": media_type,
        "version": 2,
        "scene": 3,
        "openid": openid,
    }).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        return {"checked": "error", "detail": str(exc)}
