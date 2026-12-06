const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    currentCity: '合肥',
    locationGranted: true,
    backendOnline: false,
    feedTab: 'recommend',
    topicFilter: '全部',
    topics: ['全部', '遛狗', '日常', '萌宠', '养宠经验', '合肥同城局'],
    searchOpen: false,
    searchQuery: '',
    hotKeywords: ['柯基', '天鹅湖', '飞盘', '布偶', '养宠经验'],
    myPets: [],
    activePet: {},
    posts: [],
    expandedPostId: 'post_1',
    replyTarget: null,
    commentDraft: '',
    playingVideoId: '',
    showPetSheet: false,
    showPrivacyGate: false,
    privacyChecked: false
  },

  onLoad() {
    this._syncFn = () => this.refreshView();
    app.subscribe(this._syncFn);
  },

  onUnload() {
    app.unsubscribe(this._syncFn);
  },

  onShow() {
    app.syncTabBar(this, 0);
    const shouldGate = !app.globalData.hasAgreedLegal && !app.globalData.guestMode;
    this.setData({ showPrivacyGate: shouldGate });
    this.refreshView();
  },

  onTogglePrivacyAgree() {
    this.setData({ privacyChecked: !this.data.privacyChecked });
  },

  onOpenLegalDoc(e) {
    const t = e.currentTarget.dataset.type || 'privacy';
    wx.navigateTo({ url: `/pages/legal/index?type=${t}` });
  },

  async onAgreeAndWxLogin() {
    if (!this.data.privacyChecked) {
      wx.showToast({ title: '请先勾选同意用户协议与隐私指引', icon: 'none' });
      return;
    }
    app.agreeLegal();
    wx.showLoading({ title: '微信登录中...' });
    const res = await app.loginWithWeChat();
    wx.hideLoading();
    this.setData({ showPrivacyGate: false });
    this.refreshView();
    if (res && res.ok) {
      wx.showToast({ title: `欢迎回来，${res.user.nickname} 🐾`, icon: 'none' });
      if (app.globalData.pendingOpenOnboard) {
        wx.switchTab({ url: '/pages/profile/index' });
      }
    } else {
      wx.showToast({ title: '已进入本地离线模式', icon: 'none' });
    }
  },

  onBrowseAsGuest() {
    app.globalData.guestMode = true;
    this.setData({ showPrivacyGate: false });
  },

  async onPullDownRefresh() {
    await app.bootstrapFromBackend();
    this.refreshView();
    wx.stopPullDownRefresh();
    wx.showToast({ title: '已刷新最新动态', icon: 'none' });
  },

  noop() {},

  refreshView() {
    const store = app.getStore();
    const prefs = store.preferences || {};
    const myPets = app.getMyPets();
    const activePet = app.getActivePet();
    const q = (this.data.searchQuery || '').trim().toLowerCase();

    const filteredPosts = (store.posts || [])
      .filter((post) => {
        if (app.isBlocked(post.user_id)) return false;
        const pet = app.getPetById(post.pet_id);
        if (this.data.feedTab === 'follow' && post.user_id !== app.globalData.currentUserId && (!pet || !pet.followed)) {
          return false;
        }
        if (this.data.feedTab === 'hot' && post.like_count < 100 && post.user_id !== app.globalData.currentUserId) {
          return false;
        }
        if (this.data.topicFilter !== '全部' && (post.topic_tags || []).indexOf(this.data.topicFilter) === -1) {
          return false;
        }
        if (q) {
          const hay = [
            post.content,
            post.location_name,
            (post.topic_tags || []).join(' '),
            pet ? pet.name : '',
            pet ? pet.breed : ''
          ].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      })
      .map((post) => {
        const pet = app.getPetById(post.pet_id) || activePet;
        const owner = app.getUserById(post.user_id);
        let totalComments = (post.comments || []).length;
        (post.comments || []).forEach((c) => {
          totalComments += (c.replies || []).length;
        });
        return Object.assign({}, post, {
          pet,
          ownerName: owner ? owner.nickname : '同城宠友',
          isMine: post.user_id === app.globalData.currentUserId,
          totalCommentCount: totalComments
        });
      });

    this.setData({
      currentCity: prefs.currentCity || '合肥',
      locationGranted: prefs.locationGranted !== false,
      backendOnline: app.globalData.backendOnline,
      myPets,
      activePet,
      posts: filteredPosts
    });
    app.syncTabBar(this, 0);
  },

  onPickCity() {
    const items = ['合肥', '杭州', '上海', '成都', '切换：未授权定位（展示热门全城）'];
    wx.showActionSheet({
      itemList: items,
      success: (res) => {
        const store = app.getStore();
        if (res.tapIndex === 4) {
          store.preferences.locationGranted = !store.preferences.locationGranted;
          api.request('PUT', '/api/me/preferences', { locationGranted: store.preferences.locationGranted });
          wx.showToast({
            title: store.preferences.locationGranted ? '已恢复同城定位' : '已切换热门城市流',
            icon: 'none'
          });
        } else {
          const chosen = items[res.tapIndex];
          store.preferences.currentCity = chosen;
          store.preferences.locationGranted = true;
          api.request('PUT', '/api/me/preferences', { currentCity: chosen, locationGranted: true });
          wx.showToast({ title: '已切换至 ' + chosen, icon: 'none' });
        }
        app.persistLocal();
        this.refreshView();
      }
    });
  },

  onSwitchFeedTab(e) {
    this.setData({ feedTab: e.currentTarget.dataset.tab }, () => this.refreshView());
  },

  onSelectTopic(e) {
    this.setData({ topicFilter: e.currentTarget.dataset.topic }, () => this.refreshView());
  },

  onResetFilters() {
    this.setData({ feedTab: 'recommend', topicFilter: '全部', searchQuery: '' }, () => this.refreshView());
  },

  onToggleSearch() {
    this.setData({ searchOpen: !this.data.searchOpen });
  },

  onSearchInput(e) {
    this.setData({ searchQuery: e.detail.value }, () => this.refreshView());
  },

  onTapHotKw(e) {
    this.setData({ searchQuery: e.currentTarget.dataset.kw }, () => this.refreshView());
  },

  onClearSearch() {
    this.setData({ searchQuery: '' }, () => this.refreshView());
  },

  onOpenPetSwitcher() {
    this.setData({ showPetSheet: true });
  },

  onCloseSheets() {
    this.setData({ showPetSheet: false });
  },

  async onSelectActivePet(e) {
    const pet = await app.switchActivePet(e.currentTarget.dataset.petId);
    this.setData({ showPetSheet: false });
    if (pet) {
      wx.showToast({ title: `已切为「${pet.name}」出场`, icon: 'none' });
    }
  },

  onGoCreatePet() {
    this.setData({ showPetSheet: false });
    wx.switchTab({
      url: '/pages/profile/index',
      success: () => {
        app.globalData.pendingOpenOnboard = true;
      }
    });
  },

  onGoEvents() {
    wx.navigateTo({ url: '/pages/events/index?tab=activities' });
  },

  onGoWalkTeam() {
    wx.navigateTo({ url: '/pages/events/index?tab=teams&openTeam=wt_swanlake' });
  },

  onOpenPetProfile(e) {
    const petId = e.currentTarget.dataset.petId;
    if (!petId) return;
    wx.navigateTo({ url: `/pages/pet-profile/index?petId=${petId}` });
  },

  onToggleFollow(e) {
    const petId = e.currentTarget.dataset.petId;
    const pet = app.getPetById(petId);
    if (!pet) return;
    pet.followed = !pet.followed;
    app.persistLocal();
    api.request('POST', `/api/pets/${encodeURIComponent(petId)}/follow`);
    this.refreshView();
    wx.showToast({ title: pet.followed ? `已关注「${pet.name}」` : '已取消关注', icon: 'none' });
  },

  onPreviewImage(e) {
    const urls = e.currentTarget.dataset.urls || [];
    const current = e.currentTarget.dataset.current || urls[0];
    wx.previewImage({ urls, current });
  },

  onToggleVideo(e) {
    const id = e.currentTarget.dataset.postId;
    this.setData({ playingVideoId: this.data.playingVideoId === id ? '' : id });
  },

  onJumpNearby(e) {
    app.globalData.focusNearbyPetId = e.currentTarget.dataset.petId;
    wx.switchTab({ url: '/pages/nearby/index' });
  },

  onJumpNearbyWalk(e) {
    app.globalData.focusNearbyPetId = e.currentTarget.dataset.petId;
    app.globalData.autoOpenWalkInvite = true;
    wx.switchTab({ url: '/pages/nearby/index' });
  },

  onToggleLike(e) {
    const postId = e.currentTarget.dataset.postId;
    const post = (app.getStore().posts || []).find((p) => p.id === postId);
    if (!post) return;
    post.liked = !post.liked;
    post.like_count += post.liked ? 1 : -1;
    app.persistLocal();
    api.request('POST', `/api/posts/${encodeURIComponent(postId)}/like`);
    this.refreshView();
    if (post.liked && wx.vibrateShort) wx.vibrateShort({ type: 'light' });
  },

  onToggleCollect(e) {
    const postId = e.currentTarget.dataset.postId;
    const post = (app.getStore().posts || []).find((p) => p.id === postId);
    if (!post) return;
    post.collected = !post.collected;
    post.collect_count += post.collected ? 1 : -1;
    app.persistLocal();
    api.request('POST', `/api/posts/${encodeURIComponent(postId)}/collect`);
    this.refreshView();
    wx.showToast({ title: post.collected ? '已加入收藏 ⭐' : '已取消收藏', icon: 'none' });
  },

  onToggleComments(e) {
    const postId = e.currentTarget.dataset.postId;
    this.setData({
      expandedPostId: this.data.expandedPostId === postId ? '' : postId,
      replyTarget: null
    });
  },

  onStartReply(e) {
    const { postId, cmId, petName } = e.currentTarget.dataset;
    this.setData({ replyTarget: { postId, commentId: cmId, petName } });
  },

  onCancelReply() {
    this.setData({ replyTarget: null });
  },

  onCommentInput(e) {
    this.setData({ commentDraft: e.detail.value });
  },

  async onSubmitComment(e) {
    const postId = e.currentTarget.dataset.postId;
    const text = (this.data.commentDraft || '').trim();
    if (!text) return;

    const safetyErr = app.checkContentSafety(text);
    if (safetyErr) {
      wx.showToast({ title: safetyErr, icon: 'none' });
      return;
    }

    const store = app.getStore();
    const post = (store.posts || []).find((p) => p.id === postId);
    if (!post) return;
    const activePet = app.getActivePet();
    const replyTarget = this.data.replyTarget;
    const isSubReply = replyTarget && replyTarget.postId === postId;
    const newId = (isSubReply ? 'r_' : 'c_') + Date.now();

    await api.request('POST', `/api/posts/${encodeURIComponent(postId)}/comments`, {
      id: newId,
      parent_id: isSubReply ? replyTarget.commentId : null,
      pet_id: activePet.id,
      pet_name: activePet.name,
      pet_gender: activePet.gender,
      pet_avatar: activePet.avatar,
      reply_to_name: isSubReply ? replyTarget.petName : '',
      content: text
    });

    if (isSubReply) {
      const parent = (post.comments || []).find((c) => c.id === replyTarget.commentId);
      if (parent) {
        parent.replies = parent.replies || [];
        parent.replies.push({
          id: newId,
          pet_id: activePet.id,
          pet_name: activePet.name,
          pet_gender: activePet.gender,
          reply_to: replyTarget.petName,
          content: text,
          time: '刚刚'
        });
      }
    } else {
      post.comments = post.comments || [];
      post.comments.push({
        id: newId,
        pet_id: activePet.id,
        pet_name: activePet.name,
        pet_gender: activePet.gender,
        pet_avatar: activePet.avatar,
        content: text,
        time: '刚刚',
        replies: []
      });
    }

    app.persistLocal();
    this.setData({ commentDraft: '', replyTarget: null });
    this.refreshView();
    wx.showToast({ title: '评论已发布 🐾', icon: 'none' });
  },

  onShareAppMessage(opts) {
    if (opts.from === 'button' && opts.target && opts.target.dataset) {
      const postId = opts.target.dataset.postId;
      const post = (app.getStore().posts || []).find((p) => p.id === postId);
      if (post) {
        post.share_count = (post.share_count || 0) + 1;
        app.persistLocal();
        api.request('POST', `/api/posts/${encodeURIComponent(postId)}/share`);
        this.refreshView();
      }
      return {
        title: '🐾 爪友圈：' + (opts.target.dataset.title || '来看看这只超可爱的毛孩子！').slice(0, 28),
        path: '/pages/home/index'
      };
    }
    return {
      title: '爪友圈 — 和毛孩子，遇见更大的世界',
      path: '/pages/home/index'
    };
  }
});
