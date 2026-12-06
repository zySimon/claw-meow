/* ==========================================================================
   爪友圈微信小程序 — 网络通信与路径规范化模块
   默认对接本机全栈后端 http://127.0.0.1:8098 (REST API + SQLite)
   真机/离线未连本机服务时自动无感切换为 wx.Storage 本地持久化，永不白屏报错
   ========================================================================== */

const API_BASE = 'http://127.0.0.1:8098';

function normalizeAssetUrl(url) {
  if (!url) return '/assets/images/golden_park.jpg';
  if (typeof url === 'string') {
    if (url.indexOf('data:image/svg+xml') === 0) {
      return '/assets/icons/owner_avatar.png';
    }
    if (url.indexOf('./assets/') === 0) {
      return url.substring(1);
    }
  }
  return url;
}

function toAvatarThumb(avatarUrl) {
  const clean = normalizeAssetUrl(avatarUrl);
  if (clean.indexOf('/assets/images/') === 0) {
    return clean.replace('/assets/images/', '/assets/avatars/');
  }
  return clean;
}

function normalizeServerBootstrap(raw) {
  if (!raw) return null;

  (raw.users || []).forEach((u) => {
    u.avatar = normalizeAssetUrl(u.avatar);
  });

  (raw.pets || []).forEach((p) => {
    p.avatar = normalizeAssetUrl(p.avatar);
    p.markerIcon = toAvatarThumb(p.avatar);
    p.album = (p.album || [p.avatar]).map(normalizeAssetUrl);
  });

  (raw.posts || []).forEach((post) => {
    post.media_urls = (post.media_urls || []).map(normalizeAssetUrl);
    (post.comments || []).forEach((c) => {
      c.pet_avatar = normalizeAssetUrl(c.pet_avatar);
    });
  });

  (raw.walk_teams || []).forEach((wt) => {
    if (wt.cover_url) wt.cover_url = normalizeAssetUrl(wt.cover_url);
  });

  (raw.interestGroups || []).forEach((g) => {
    g.avatar = normalizeAssetUrl(g.avatar);
  });

  (raw.conversations || []).forEach((conv) => {
    conv.avatar = normalizeAssetUrl(conv.avatar);
    (conv.messages || []).forEach((m) => {
      if (m.imageUrl) m.imageUrl = normalizeAssetUrl(m.imageUrl);
    });
  });

  if (raw.notificationBuckets) {
    ['likes', 'follows', 'comments'].forEach((cat) => {
      (raw.notificationBuckets[cat] || []).forEach((n) => {
        n.avatar = normalizeAssetUrl(n.avatar);
        n.detail = n.detail || n.action || n.breed || n.content || '';
      });
    });
  }

  (raw.walkRecords || []).forEach((r) => {
    if (!r.buddiesText) {
      r.buddiesText = Array.isArray(r.buddies) ? r.buddies.join('、') : '';
    }
  });

  return raw;
}

function request(method, path, data) {
  return new Promise((resolve) => {
    wx.request({
      url: API_BASE + path,
      method: method || 'GET',
      data: data || undefined,
      timeout: 2400,
      header: { 'content-type': 'application/json' },
      success(res) {
        const body = res.data || {};
        body.httpStatus = res.statusCode;
        resolve(body);
      },
      fail() {
        resolve({ ok: false, offline: true });
      }
    });
  });
}

module.exports = {
  API_BASE,
  normalizeAssetUrl,
  toAvatarThumb,
  normalizeServerBootstrap,
  request
};
