/* ==========================================================================
   爪友圈微信小程序 — 全局 App 实例与双身份状态中心
   ========================================================================== */

const { createInitialSeed } = require('./utils/mockSeed');
const api = require('./utils/api');

const STORAGE_KEY = 'zyq_mp_store_v1';
const BANNED_WORDS = ['代购微商', '赌博', '违禁', '虐待', '假药', '色情', '诈骗'];

App({
  globalData: {
    currentUserId: 'u_me',
    wxLoginCode: '',
    backendOnline: false,
    store: null,
    parks: [
      { id: 'park_1', name: '天鹅湖公园南草坪', tag: '视野开阔 · 饮水点近', distance: '320m', lat: 31.8162, lng: 117.2234 },
      { id: 'park_2', name: '绿轴公园阳光大草坪', tag: '树荫充足 · 适合中小犬', distance: '540m', lat: 31.8125, lng: 117.2285 },
      { id: 'park_3', name: '骆岗中央公园萌宠乐园', tag: '专属围栏 · 飞盘圣地', distance: '1.8km', lat: 31.7685, lng: 117.3021 },
      { id: 'park_4', name: '翡翠湖迎宾草坪', tag: '环湖步道 · 傍晚凉爽', distance: '2.4km', lat: 31.7824, lng: 117.2055 }
    ],
    cities: ['合肥', '杭州', '上海', '成都']
  },

  _listeners: [],

  onLaunch() {
    // 1. 先加载本地缓存或初始种子数据，确保首屏零等待渲染
    const cached = wx.getStorageSync(STORAGE_KEY);
    this.globalData.store = cached && cached.pets ? cached : createInitialSeed();

    // 2. 调用微信官方登录获取临时登录凭证 code
    wx.login({
      success: (res) => {
        if (res.code) {
          this.globalData.wxLoginCode = res.code;
        }
      }
    });

    // 3. 异步同步本机 Python + SQLite 全栈后端最新数据
    this.bootstrapFromBackend();
  },

  async bootstrapFromBackend() {
    const res = await api.request('GET', '/api/bootstrap');
    if (res && res.ok && res.data) {
      this.globalData.store = api.normalizeServerBootstrap(res.data);
      this.globalData.backendOnline = true;
      this.persistLocal();
      this.notifyListeners();
      return true;
    }
    this.globalData.backendOnline = false;
    return false;
  },

  subscribe(fn) {
    if (typeof fn === 'function' && this._listeners.indexOf(fn) === -1) {
      this._listeners.push(fn);
    }
  },

  unsubscribe(fn) {
    this._listeners = this._listeners.filter((item) => item !== fn);
  },

  notifyListeners() {
    this._listeners.forEach((fn) => {
      try { fn(); } catch (e) {}
    });
  },

  getStore() {
    if (!this.globalData.store) {
      this.globalData.store = createInitialSeed();
    }
    return this.globalData.store;
  },

  persistLocal() {
    try {
      wx.setStorageSync(STORAGE_KEY, this.globalData.store);
    } catch (e) {}
  },

  async resetAllData() {
    const res = await api.request('POST', '/api/admin/reset-demo');
    if (res && res.ok && res.data) {
      this.globalData.store = api.normalizeServerBootstrap(res.data);
      this.globalData.backendOnline = true;
    } else {
      this.globalData.store = createInitialSeed();
    }
    this.persistLocal();
    this.notifyListeners();
  },

  getCurrentUser() {
    const store = this.getStore();
    return (store.users || []).find((u) => u.id === this.globalData.currentUserId) || store.users[0];
  },

  getMyPets() {
    const store = this.getStore();
    return (store.pets || []).filter((p) => p.user_id === this.globalData.currentUserId);
  },

  getActivePet() {
    const store = this.getStore();
    const myPets = this.getMyPets();
    const activeId = store.preferences && store.preferences.activePetId;
    return myPets.find((p) => p.id === activeId) || myPets[0] || store.pets[0];
  },

  getPetById(petId) {
    return (this.getStore().pets || []).find((p) => p.id === petId);
  },

  getUserById(userId) {
    return (this.getStore().users || []).find((u) => u.id === userId);
  },

  isBlocked(userId) {
    if (!userId) return false;
    return (this.getStore().blacklist || []).some((b) => b.userId === userId);
  },

  getUnreadCount() {
    const store = this.getStore();
    let total = 0;
    (store.conversations || []).forEach((c) => {
      if (!this.isBlocked(c.targetUserId)) {
        total += Number(c.unreadCount || 0);
      }
    });
    const buckets = store.notificationBuckets || {};
    ['likes', 'follows', 'comments'].forEach((k) => {
      (buckets[k] || []).forEach((item) => {
        if (item.unread) total += 1;
      });
    });
    return total;
  },

  syncTabBar(pageInstance, selectedIndex) {
    if (pageInstance && typeof pageInstance.getTabBar === 'function') {
      const tb = pageInstance.getTabBar();
      if (tb) {
        tb.setData({
          selected: selectedIndex,
          unread: this.getUnreadCount()
        });
      }
    }
  },

  async switchActivePet(petId) {
    const store = this.getStore();
    const pet = this.getPetById(petId);
    if (!pet) return null;
    store.preferences.activePetId = pet.id;
    this.persistLocal();
    api.request('PUT', '/api/me/preferences', { activePetId: pet.id });
    this.notifyListeners();
    return pet;
  },

  checkContentSafety(text) {
    const s = String(text || '');
    for (let i = 0; i < BANNED_WORDS.length; i++) {
      if (s.indexOf(BANNED_WORDS[i]) !== -1) {
        return `检测到敏感或违规营销词「${BANNED_WORDS[i]}」，请修改后再发布`;
      }
    }
    return '';
  }
});
