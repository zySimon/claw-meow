const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    convId: '',
    conv: { messages: [] },
    activePet: {},
    draftText: '',
    bottomAnchor: 'msg_bottom_end'
  },

  onLoad(options) {
    const convId = (options && options.convId) || 'conv_qixi_friend';
    this.setData({ convId }, () => this.refreshChat(true));
  },

  refreshChat(scrollBottom) {
    const store = app.getStore();
    const conv = (store.conversations || []).find((c) => c.id === this.data.convId) || store.conversations[0];
    if (conv) {
      conv.unreadCount = 0;
      app.persistLocal();
      api.request('POST', `/api/conversations/${encodeURIComponent(conv.id)}/read`);
      wx.setNavigationBarTitle({ title: conv.title });
    }
    this.setData({
      conv: conv || { messages: [] },
      activePet: app.getActivePet()
    }, () => {
      if (scrollBottom) {
        this.setData({ bottomAnchor: 'msg_bottom_end' });
      }
    });
  },

  onDraftInput(e) {
    this.setData({ draftText: e.detail.value });
  },

  async onSendText() {
    const text = (this.data.draftText || '').trim();
    if (!text) return;
    const err = app.checkContentSafety(text);
    if (err) {
      wx.showToast({ title: err, icon: 'none' });
      return;
    }

    const store = app.getStore();
    const conv = (store.conversations || []).find((c) => c.id === this.data.convId);
    if (!conv) return;
    const activePet = app.getActivePet();
    const msgId = 'im_txt_' + Date.now();

    conv.messages.push({
      id: msgId,
      sender: 'me',
      myPetName: activePet.name,
      msg_type: 'text',
      content: text,
      created_at: '刚刚'
    });
    conv.updatedText = '刚刚';
    app.persistLocal();
    api.request('POST', `/api/conversations/${encodeURIComponent(conv.id)}/messages`, {
      id: msgId,
      sender: 'me',
      myPetName: activePet.name,
      msg_type: 'text',
      content: text
    });

    this.setData({ draftText: '' }, () => this.refreshChat(true));

    /* 模拟宠友暖心自动回复 */
    setTimeout(() => {
      const replyId = 'im_re_' + Date.now();
      const replyName = conv.isGroup ? '群友·柯基Lucky' : conv.title;
      const replyTxt = `收到啦！我家毛孩子听到要跟「${activePet.name}」一起玩已经开始摇尾巴啦🐾`;
      conv.messages.push({
        id: replyId,
        sender: 'them',
        senderName: replyName,
        msg_type: 'text',
        content: replyTxt,
        created_at: '刚刚'
      });
      app.persistLocal();
      api.request('POST', `/api/conversations/${encodeURIComponent(conv.id)}/messages`, {
        id: replyId,
        sender: 'them',
        senderName: replyName,
        msg_type: 'text',
        content: replyTxt
      });
      this.refreshChat(true);
    }, 700);
  },

  /* 调用微信原生相册/相机上传并发送永久萌照 */
  onSendAlbumPhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const tempPath = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!tempPath) return;
        wx.showLoading({ title: '发送图片中...' });
        const up = await api.uploadFile(tempPath);
        wx.hideLoading();
        if (up && up.ok && up.url) {
          this.appendMediaMessage('image', '', { imageUrl: up.url });
        } else {
          wx.showToast({ title: (up && up.error) || '图片上传失败', icon: 'none' });
        }
      },
      fail: () => {
        /* 模拟器取消时忽略 */
      }
    });
  },

  onSendParkLocation() {
    const parks = app.globalData.parks.map((p) => p.name);
    wx.showActionSheet({
      itemList: parks,
      success: (res) => {
        const chosen = parks[res.tapIndex];
        this.appendMediaMessage('location', chosen, {
          locationName: '合肥·' + chosen,
          distance: '已模糊偏移保护 · 适合奔跑'
        });
      }
    });
  },

  appendMediaMessage(msgType, content, extra) {
    const store = app.getStore();
    const conv = (store.conversations || []).find((c) => c.id === this.data.convId);
    if (!conv) return;
    const activePet = app.getActivePet();
    const msgId = 'im_m_' + Date.now();

    conv.messages.push(Object.assign({
      id: msgId,
      sender: 'me',
      myPetName: activePet.name,
      msg_type: msgType,
      content,
      created_at: '刚刚'
    }, extra));
    conv.updatedText = '刚刚';
    app.persistLocal();
    api.request('POST', `/api/conversations/${encodeURIComponent(conv.id)}/messages`, {
      id: msgId,
      sender: 'me',
      myPetName: activePet.name,
      msg_type: msgType,
      content,
      extra
    });
    this.refreshChat(true);
  },

  onQuickWalkCard() {
    const conv = this.data.conv;
    if (!conv || !conv.targetPetId) return;
    app.globalData.focusNearbyPetId = conv.targetPetId;
    app.globalData.autoOpenWalkInvite = true;
    wx.switchTab({ url: '/pages/nearby/index' });
  },

  async onDecideInvite(e) {
    const { msgId, reply } = e.currentTarget.dataset;
    const store = app.getStore();
    const conv = (store.conversations || []).find((c) => c.id === this.data.convId);
    if (!conv) return;
    const activePet = app.getActivePet();
    const msg = (conv.messages || []).find((m) => m.id === msgId);

    if (msg) {
      msg.inviteStatus = reply;
      if (reply === 'accepted') {
        conv.scheduleBanner = `📅 已达成约遛：${msg.walkTime} · ${msg.walkLocation}`;
        conv.messages.push({
          id: 'im_ok_' + Date.now(),
          sender: 'me',
          myPetName: activePet.name,
          msg_type: 'text',
          content: '我已点击「接受」！日程已建好，到时候带牵引绳和小零食草坪见🐾',
          created_at: '刚刚'
        });
      }
    }
    app.persistLocal();
    await api.request('POST', `/api/messages/${encodeURIComponent(msgId)}/walk-decision`, {
      convId: conv.id,
      reply,
      activePetName: activePet.name
    });
    this.refreshChat(true);
    wx.showToast({ title: reply === 'accepted' ? '🎉 约遛已达成！' : '已礼貌婉拒', icon: 'none' });
  },

  onPreviewChatImg(e) {
    const url = e.currentTarget.dataset.url;
    wx.previewImage({ urls: [url], current: url });
  },

  onGoBack() {
    app.navigateBackSafe('/pages/messages/index');
  },

  onViewTargetProfile() {
    wx.navigateTo({ url: `/pages/pet-profile/index?petId=${this.data.conv.targetPetId}` });
  },

  onReportUser() {
    const reasons = ['微商虚假广告', '言语不当骚扰', '不文明养宠行为'];
    wx.showActionSheet({
      itemList: reasons,
      success: async (res) => {
        const reason = reasons[res.tapIndex];
        app.getStore().reports.unshift({
          id: 'rp_' + Date.now(),
          targetName: this.data.conv.title,
          reason,
          time: '刚刚提交'
        });
        app.persistLocal();
        await api.request('POST', '/api/reports', {
          targetUid: this.data.conv.targetUserId,
          targetName: this.data.conv.title,
          reason
        });
        wx.showToast({ title: '举报已提交审核', icon: 'none' });
      }
    });
  },

  onBlockUser() {
    wx.showModal({
      title: '拉黑该用户',
      content: `拉黑后将屏蔽与「${this.data.conv.title}」的私聊及社区动态。`,
      confirmColor: '#C2185B',
      success: async (res) => {
        if (!res.confirm) return;
        const uid = this.data.conv.targetUserId;
        if (uid && !app.isBlocked(uid)) {
          app.getStore().blacklist.unshift({
            userId: uid,
            nickname: this.data.conv.title,
            reason: '私聊窗口拉黑',
            blockedAt: '2026-12-06'
          });
          app.persistLocal();
          await api.request('POST', '/api/blacklist', { userId: uid, nickname: this.data.conv.title });
        }
        wx.showToast({ title: '已拉黑屏蔽', icon: 'none' });
        setTimeout(() => wx.navigateBack(), 500);
      }
    });
  }
});
