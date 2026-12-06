/* ==========================================================================
   爪友圈微信小程序 — 网络通信、JWT 鉴权与真实媒体上传模块
   默认对接本机全栈后端 http://127.0.0.1:8098 (REST API + SQLite)
   真机/离线未连本机服务时自动无感切换为 wx.Storage 本地持久化，永不白屏报错
   ========================================================================== */

const API_BASE = 'http://127.0.0.1:8098';
const TOKEN_KEY = 'zyq_mp_token';

function getToken() {
  try {
    return wx.getStorageSync(TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

function setToken(token) {
  try {
    if (token) wx.setStorageSync(TOKEN_KEY, token);
    else wx.removeStorageSync(TOKEN_KEY);
  } catch (e) {}
}

function clearToken() {
  setToken('');
}

function normalizeAssetUrl(url) {
  if (!url) return '/assets/images/golden_park.jpg';
  if (typeof url === 'string') {
    if (url.indexOf('data:image/svg+xml') === 0) {
      return '/assets/icons/owner_avatar.png';
    }
    if (url.indexOf('./assets/') === 0) {
      return url.substring(1);
    }
    if (url.indexOf('/uploads/') === 0) {
      return API_BASE + url;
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
    const header = { 'content-type': 'application/json' };
    const tok = getToken();
    if (tok) {
      header.Authorization = 'Bearer ' + tok;
    }
    wx.request({
      url: API_BASE + path,
      method: method || 'GET',
      data: data || undefined,
      timeout: 3000,
      header,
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

function uploadFile(filePath) {
  return new Promise((resolve) => {
    const tok = getToken();
    const header = {};
    if (tok) {
      header.Authorization = 'Bearer ' + tok;
    }
    if (!wx.uploadFile) {
      resolve({ ok: true, url: filePath, serverPath: filePath, localOnly: true });
      return;
    }
    wx.uploadFile({
      url: API_BASE + '/api/upload',
      filePath,
      name: 'file',
      header,
      success(res) {
        try {
          const json = typeof res.data === 'string' ? JSON.parse(res.data) : (res.data || {});
          if (res.statusCode >= 200 && res.statusCode < 300 && json.ok && json.url) {
            resolve({
              ok: true,
              url: API_BASE + json.url,
              serverPath: json.url,
              mediaType: json.mediaType,
              size: json.size
            });
            return;
          }
          resolve({ ok: false, error: json.error || '上传校验未通过' });
        } catch (err) {
          resolve({ ok: true, url: filePath, serverPath: filePath, localOnly: true });
        }
      },
      fail() {
        // 离线或未连本地服务端时平滑回退本地临时路径
        resolve({ ok: true, url: filePath, serverPath: filePath, localOnly: true });
      }
    });
  });
}

module.exports = {
  API_BASE,
  getToken,
  setToken,
  clearToken,
  normalizeAssetUrl,
  toAvatarThumb,
  normalizeServerBootstrap,
  request,
  uploadFile
};
