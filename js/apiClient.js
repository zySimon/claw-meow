/* ==========================================================================
   爪友圈 (PawCircle) — 前端 REST API 客户端与 JWT + SQLite 状态同步层
   当通过 app.py 访问时自动获取 JWT 并启用全量 SQLite 实时持久化；file:// 离线打开时平滑回退内存模式
   ========================================================================== */

(function () {
  const isHttpOrigin = window.location.protocol === 'http:' || window.location.protocol === 'https:';
  const TOKEN_KEY = 'zyq_jwt_token';

  function getToken() {
    try {
      return window.localStorage ? window.localStorage.getItem(TOKEN_KEY) || '' : '';
    } catch (e) {
      return '';
    }
  }

  function setToken(tok) {
    try {
      if (window.localStorage) {
        if (tok) window.localStorage.setItem(TOKEN_KEY, tok);
        else window.localStorage.removeItem(TOKEN_KEY);
      }
    } catch (e) {}
  }

  function applyBootstrapData(data) {
    if (!data) return;
    ZYQStore.users = data.users || ZYQStore.users;
    ZYQStore.pets = data.pets || ZYQStore.pets;
    ZYQStore.posts = data.posts || ZYQStore.posts;
    ZYQStore.walk_teams = data.walk_teams || ZYQStore.walk_teams;
    ZYQStore.interestGroups = data.interestGroups || ZYQStore.interestGroups;
    ZYQStore.conversations = data.conversations || ZYQStore.conversations;
    ZYQStore.notificationBuckets = data.notificationBuckets || ZYQStore.notificationBuckets;
    ZYQStore.walkRecords = data.walkRecords || ZYQStore.walkRecords;
    ZYQStore.blacklist = data.blacklist || ZYQStore.blacklist;
    ZYQStore.reports = data.reports || ZYQStore.reports;

    if (data.currentUser && data.currentUser.id) {
      ZYQStore.state.currentUserId = data.currentUser.id;
    }
    if (data.preferences) {
      Object.assign(ZYQStore.state, data.preferences);
    }
    if (data.dbStats) {
      ZYQStore.state.dbStats = data.dbStats;
    }
    ZYQStore.state.backendOnline = true;
  }

  async function ensureDevToken(account) {
    try {
      const res = await fetch('/api/auth/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: account || 'u_me' })
      });
      const json = await res.json();
      if (json && json.ok && json.token) {
        setToken(json.token);
        return json.token;
      }
    } catch (e) {}
    return '';
  }

  async function request(method, url, body, _retried) {
    if (!isHttpOrigin) {
      return { ok: false, offline: true };
    }
    try {
      const headers = { 'Content-Type': 'application/json' };
      const tok = getToken();
      if (tok) {
        headers.Authorization = 'Bearer ' + tok;
      }
      const opts = { method, headers };
      if (body !== undefined) {
        opts.body = JSON.stringify(body);
      }
      const res = await fetch(url, opts);
      if (res.status === 401 && !_retried && url.indexOf('/api/auth/') !== 0) {
        const fresh = await ensureDevToken('u_me');
        if (fresh) {
          return request(method, url, body, true);
        }
      }
      const json = await res.json();
      if (json && json.dbStats) {
        ZYQStore.state.dbStats = json.dbStats;
        ZYQStore.state.lastSyncedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false });
      }
      json.httpStatus = res.status;
      return json;
    } catch (err) {
      console.warn('[ZYQApi] 请求异常，保持本地乐观状态:', err);
      ZYQStore.state.backendOnline = false;
      return { ok: false, error: String(err) };
    }
  }

  window.ZYQApi = {
    getToken,
    setToken,
    applyBootstrapData,
    request,

    async bootstrap() {
      if (!isHttpOrigin) {
        ZYQStore.state.backendOnline = false;
        return false;
      }
      if (!getToken()) {
        await ensureDevToken('u_me');
      }
      const res = await request('GET', '/api/bootstrap');
      if (res && res.ok && res.data) {
        applyBootstrapData(res.data);
        return true;
      }
      return false;
    },

    savePreferences(patch) {
      return request('PUT', '/api/me/preferences', patch);
    },

    createPet(payload) {
      return request('POST', '/api/pets', payload);
    },

    toggleFollow(petId) {
      return request('POST', `/api/pets/${encodeURIComponent(petId)}/follow`);
    },

    createPost(payload) {
      return request('POST', '/api/posts', payload);
    },

    toggleLike(postId) {
      return request('POST', `/api/posts/${encodeURIComponent(postId)}/like`);
    },

    toggleCollect(postId) {
      return request('POST', `/api/posts/${encodeURIComponent(postId)}/collect`);
    },

    sharePost(postId) {
      return request('POST', `/api/posts/${encodeURIComponent(postId)}/share`);
    },

    addComment(postId, payload) {
      return request('POST', `/api/posts/${encodeURIComponent(postId)}/comments`, payload);
    },

    sendWalkInvite(payload) {
      return request('POST', '/api/walk-invites', payload);
    },

    decideWalkInvite(convId, msgId, reply, activePetName) {
      return request('POST', `/api/messages/${encodeURIComponent(msgId)}/walk-decision`, {
        convId,
        reply,
        activePetName
      });
    },

    sendChatMessage(convId, payload) {
      return request('POST', `/api/conversations/${encodeURIComponent(convId)}/messages`, payload);
    },

    markConvRead(convId) {
      return request('POST', `/api/conversations/${encodeURIComponent(convId)}/read`);
    },

    markNotificationsRead(category) {
      return request('POST', '/api/notifications/read', { category: category || null });
    },

    toggleEventSignup(eventId, petId) {
      return request('POST', `/api/events/${encodeURIComponent(eventId)}/signup`, { petId });
    },

    createEvent(payload) {
      return request('POST', '/api/events', payload);
    },

    createGroup(payload) {
      return request('POST', '/api/groups', payload);
    },

    updateLocation(payload) {
      return request('PUT', '/api/me/location', payload);
    },

    reverseGeocode(lat, lng) {
      return request('GET', `/api/map/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
    },

    nearbyParks(lat, lng, keyword) {
      return request('GET', `/api/map/nearby-parks?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&keyword=${encodeURIComponent(keyword || '公园')}`);
    },

    updateProfile(payload) {
      return request('PUT', '/api/me/profile', payload);
    },

    updatePet(petId, payload) {
      return request('PUT', `/api/pets/${encodeURIComponent(petId)}`, payload);
    },

    getSocialDetails() {
      return request('GET', '/api/me/social-details');
    },

    joinGroup(groupId, activePetName) {
      return request('POST', `/api/groups/${encodeURIComponent(groupId)}/join`, { activePetName });
    },

    createWalkTeam(payload) {
      return request('POST', '/api/walk-teams', payload);
    },

    applyWalkTeam(teamId, petId) {
      return request('POST', `/api/walk-teams/${encodeURIComponent(teamId)}/apply`, { petId });
    },

    approveWalkTeam(teamId, petId) {
      return request('POST', `/api/walk-teams/${encodeURIComponent(teamId)}/approve`, { petId });
    },

    addWalkRecord(payload) {
      return request('POST', '/api/walk-records', payload);
    },

    blockUser(userId, nickname) {
      return request('POST', '/api/blacklist', { userId, nickname });
    },

    unblockUser(userId) {
      return request('DELETE', `/api/blacklist/${encodeURIComponent(userId)}`);
    },

    submitReport(payload) {
      return request('POST', '/api/reports', payload);
    },

    deleteAccount() {
      return request('POST', '/api/account/delete');
    },

    restoreAccount() {
      return request('POST', '/api/account/restore');
    },

    async resetDemoDb() {
      const res = await request('POST', '/api/admin/reset-demo');
      if (res && res.ok) {
        if (res.token) setToken(res.token);
        if (res.data) applyBootstrapData(res.data);
      }
      return res;
    }
  };
})();
