const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    quadList: [],
    activeCat: '',
    activeCatTitle: '',
    bucketItems: [],
    walkInvites: [],
    wxSubscribeEnabled: true,
    conversations: []
  },

  onLoad() {
    this._syncFn = () => this.refreshView();
    app.subscribe(this._syncFn);
  },

  onUnload() {
    app.unsubscribe(this._syncFn);
  },

  onShow() {
    app.syncTabBar(this, 2);
    this.refreshView();
  },

  refreshView() {
    const store = app.getStore();
    const buckets = store.notificationBuckets || { likes: [], follows: [], comments: [] };

    const walkInvites = [];
    const convs = (store.conversations || [])
      .filter((c) => !app.isBlocked(c.targetUserId))
      .map((c) => {
        const msgs = c.messages || [];
        msgs.forEach((m) => {
          if (m.msg_type === 'walk_invite') {
            walkInvites.push(Object.assign({}, m, {
              convId: c.id,
              convTitle: c.title,
              convAvatar: c.avatar
            }));
          }
        });
        const last = msgs[msgs.length - 1];
        let previewText = '打个招呼吧~';
        if (last) {
          if (last.msg_type === 'walk_invite') previewText = `[约遛卡片] ${last.walkTime} · ${last.walkLocation}`;
          else if (last.msg_type === 'image') previewText = '[萌宠照片]';
          else if (last.msg_type === 'location') previewText = `[位置] ${last.locationName}`;
          else previewText = last.content;
        }
        return Object.assign({}, c, { previewText });
      });

    const pendingWalks = walkInvites.filter((w) => w.inviteStatus === 'pending').length;
    const quadList = [
      { key: 'likes', emoji: '🧡', label: '赞和收藏', badge: (buckets.likes || []).filter((x) => x.unread).length },
      { key: 'follows', emoji: '🐾', label: '新增关注', badge: (buckets.follows || []).filter((x) => x.unread).length },
      { key: 'comments', emoji: '💬', label: '评论和@', badge: (buckets.comments || []).filter((x) => x.unread).length },
      { key: 'walks', emoji: '🔔', label: '约遛通知', badge: pendingWalks }
    ];

    const titles = {
      likes: '🧡 收到的赞和收藏',
      follows: '🐾 新增关注宠友',
      comments: '💬 评论和 @ 互动',
      walks: '🔔 约遛通知中心'
    };

    const cat = this.data.activeCat;
    this.setData({
      quadList,
      activeCatTitle: titles[cat] || '',
      bucketItems: cat && buckets[cat] ? buckets[cat] : [],
      walkInvites,
      wxSubscribeEnabled: store.preferences && store.preferences.wxSubscribeEnabled !== false,
      conversations: convs
    });
    app.syncTabBar(this, 2);
  },

  onToggleCategory(e) {
    const cat = e.currentTarget.dataset.cat;
    const nextCat = (!cat || this.data.activeCat === cat) ? '' : cat;
    const store = app.getStore();
    if (nextCat && store.notificationBuckets && store.notificationBuckets[nextCat]) {
      store.notificationBuckets[nextCat].forEach((x) => { x.unread = false; });
      app.persistLocal();
      api.request('POST', '/api/notifications/read', { category: nextCat });
    }
    this.setData({ activeCat: nextCat }, () => this.refreshView());
  },

  onMarkAllRead() {
    const store = app.getStore();
    (store.conversations || []).forEach((c) => { c.unreadCount = 0; });
    ['likes', 'follows', 'comments'].forEach((k) => {
      ((store.notificationBuckets && store.notificationBuckets[k]) || []).forEach((x) => { x.unread = false; });
    });
    app.persistLocal();
    api.request('POST', '/api/notifications/read', { category: null });
    this.refreshView();
    wx.showToast({ title: '全部通知已读', icon: 'none' });
  },

  onTapSubscribeWx() {
    const store = app.getStore();
    store.preferences.wxSubscribeEnabled = !store.preferences.wxSubscribeEnabled;
    app.persistLocal();
    api.request('PUT', '/api/me/preferences', { wxSubscribeEnabled: store.preferences.wxSubscribeEnabled });
    if (store.preferences.wxSubscribeEnabled && wx.requestSubscribeMessage) {
      try {
        wx.requestSubscribeMessage({ tmplIds: ['DEMO_WALK_NOTIFY'], complete() {} });
      } catch (e) {}
    }
    this.refreshView();
    wx.showToast({
      title: store.preferences.wxSubscribeEnabled ? '已开启微信订阅提醒' : '已暂停订阅提醒',
      icon: 'none'
    });
  },

  async onDecideWalk(e) {
    const { convId, msgId, reply } = e.currentTarget.dataset;
    const store = app.getStore();
    const conv = (store.conversations || []).find((c) => c.id === convId);
    const activePet = app.getActivePet();

    if (conv) {
      const msg = (conv.messages || []).find((m) => m.id === msgId);
      if (msg) {
        msg.inviteStatus = reply;
        if (reply === 'accepted') {
          conv.scheduleBanner = `📅 已达成约遛：${msg.walkTime} · ${msg.walkLocation}`;
          conv.messages.push({
            id: 'im_sys_' + Date.now(),
            sender: 'me',
            myPetName: activePet.name,
            msg_type: 'text',
            content: '太棒啦！我已点击「接受」，日程提醒已建好，草坪不见不散🐾',
            created_at: '刚刚'
          });
        }
      }
    }
    app.persistLocal();
    await api.request('POST', `/api/messages/${encodeURIComponent(msgId)}/walk-decision`, {
      convId,
      reply,
      activePetName: activePet.name
    });
    this.refreshView();
    wx.showToast({
      title: reply === 'accepted' ? '🎉 已接受约遛并生成日程！' : '已温和婉拒对方',
      icon: 'none'
    });
  },

  onOpenChat(e) {
    const convId = e.currentTarget.dataset.convId;
    wx.navigateTo({ url: `/pages/chat/index?convId=${convId}` });
  }
});
