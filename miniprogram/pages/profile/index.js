const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    subPage: '',
    me: {},
    currentCity: '合肥',
    myPets: [],
    activePet: {},
    joinedEvents: [],
    myWalkTeams: [],
    walkRecords: [],
    totalKm: '0.0',
    totalMin: 0,
    privacyStrangerWalk: true,
    privacyShowVaccine: true,
    blacklist: [],
    reports: [],
    accountDeletedDemo: false,

    /* 30秒建档与注销抽屉 */
    showOnboardSheet: false,
    presetAvatars: [
      '/assets/images/puppy_party.jpg',
      '/assets/images/golden_park.jpg',
      '/assets/images/corgi_walk.jpg',
      '/assets/images/ragdoll_sun.jpg',
      '/assets/images/british_cat.jpg'
    ],
    tagPool: ['社牛本牛', '温顺亲人', '爱玩飞盘', '慢热甜妹', '贪吃小猪', '随行牵绳', '小型犬友好', '好奇宝宝'],
    onboard: {
      avatar: '/assets/images/puppy_party.jpg',
      name: '',
      breed: '柴犬',
      species: 'dog',
      gender: 'male',
      tags: ['社牛本牛', '温顺亲人', '爱玩飞盘']
    },
    showDeleteSheet: false,
    deleteConfirmWord: '',
    showEditProfileSheet: false,
    editProfile: {
      avatar: '',
      serverAvatar: '',
      nickname: ''
    },
    socialDetails: {
      following: [],
      followers: [],
      likesReceived: []
    }
  },

  onLoad() {
    this._syncFn = () => this.refreshView();
    app.subscribe(this._syncFn);
  },

  onUnload() {
    app.unsubscribe(this._syncFn);
    app.setTabBarHidden(this, false);
  },

  onHide() {
    app.setTabBarHidden(this, false);
  },

  onShow() {
    app.syncTabBar(this, 3);
    const hasOpenSheet = Boolean(this.data.showOnboardSheet || this.data.showEditProfileSheet || this.data.showDeleteSheet);
    if (app.globalData.pendingOpenOnboard) {
      app.globalData.pendingOpenOnboard = false;
      this.setData({ showOnboardSheet: true });
      app.setTabBarHidden(this, true);
    } else {
      app.setTabBarHidden(this, hasOpenSheet);
    }
    this.refreshView();
    this.loadSocialDetails();
  },

  noop() {},

  refreshView() {
    const store = app.getStore();
    const prefs = store.preferences || {};
    const me = app.getCurrentUser();
    const myPets = app.getMyPets();
    const activePet = app.getActivePet();

    const joinedEvents = (store.walk_teams || []).filter((x) => x.type === 'event' && x.joined);
    const myWalkTeams = (store.walk_teams || []).filter((x) => (
      x.type === 'walk' && (x.joinState === 'approved' || (x.memberPetIds || []).indexOf(activePet.id) !== -1)
    ));

    const walkRecords = store.walkRecords || [];
    const totalKm = walkRecords.reduce((s, r) => s + Number(r.distanceKm || 0), 0).toFixed(1);
    const totalMin = walkRecords.reduce((s, r) => s + Number(r.durationMin || 0), 0);

    this.setData({
      me,
      currentCity: prefs.currentCity || '合肥',
      myPets,
      activePet,
      joinedEvents,
      myWalkTeams,
      walkRecords,
      totalKm,
      totalMin,
      privacyStrangerWalk: prefs.privacyStrangerWalk !== false,
      privacyShowVaccine: prefs.privacyShowVaccine !== false,
      blacklist: store.blacklist || [],
      reports: store.reports || [],
      accountDeletedDemo: Boolean(prefs.accountDeletedDemo)
    });
    app.syncTabBar(this, 3);
  },

  async onSelectMyPet(e) {
    const pet = await app.switchActivePet(e.currentTarget.dataset.petId);
    if (pet) {
      wx.showToast({ title: `当前出场：${pet.name}`, icon: 'none' });
    }
  },

  onOpenPetDoc(e) {
    wx.navigateTo({ url: `/pages/pet-profile/index?petId=${e.currentTarget.dataset.petId}` });
  },

  onOpenDatingPoster() {
    if (!this.data.activePet || this.data.activePet.isPlaceholder) {
      this.setData({ showOnboardSheet: true });
      wx.showToast({ title: '先 30 秒创建一只毛孩子名片吧~', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: `/pages/pet-profile/index?petId=${this.data.activePet.id}&poster=1` });
  },

  onOpenSub(e) {
    const sub = e.currentTarget.dataset.sub || '';
    this.setData({ subPage: sub });
    if (sub === 'following' || sub === 'followers' || sub === 'likes') {
      this.loadSocialDetails();
    }
  },

  async loadSocialDetails() {
    const res = await api.request('GET', '/api/me/social-details');
    if (res && res.ok) {
      const following = (res.following || []).map((item) => Object.assign({}, item, {
        petAvatar: api.normalizeAssetUrl(item.petAvatar)
      }));
      const followers = (res.followers || []).map((item) => Object.assign({}, item, {
        avatar: api.normalizeAssetUrl(item.avatar),
        petAvatar: api.normalizeAssetUrl(item.petAvatar)
      }));
      const likesReceived = (res.likesReceived || []).map((item) => Object.assign({}, item, {
        likerAvatar: api.normalizeAssetUrl(item.likerAvatar),
        likerPetAvatar: api.normalizeAssetUrl(item.likerPetAvatar),
        postThumb: api.normalizeAssetUrl(item.postThumb)
      }));

      const me = app.getCurrentUser();
      if (me && res.counts) {
        me.following = res.counts.following;
        me.followers = res.counts.followers;
        me.likesReceived = String(res.counts.likesReceived);
      }

      this.setData({
        me,
        socialDetails: { following, followers, likesReceived }
      });
      return;
    }

    // 离线兜底：从本地 store 构建我关注的宠物
    const store = app.getStore();
    const followedPets = (store.pets || [])
      .filter((p) => p.followed && p.user_id !== app.globalData.currentUserId)
      .map((p) => {
        const owner = app.getUserById(p.user_id);
        return {
          petId: p.id,
          petName: p.name,
          petAvatar: api.normalizeAssetUrl(p.avatar),
          breed: p.breed,
          gender: p.gender,
          ownerName: owner ? owner.nickname : '同城宠友',
          followed: true
        };
      });
    this.setData({
      'socialDetails.following': followedPets
    });
  },

  onOpenPetDocIfAny(e) {
    const petId = e.currentTarget.dataset.petId;
    if (!petId) return;
    wx.navigateTo({ url: `/pages/pet-profile/index?petId=${petId}` });
  },

  async onToggleFollowFromSocial(e) {
    const petId = e.currentTarget.dataset.petId;
    if (!petId) return;
    const pet = app.getPetById(petId);
    if (pet) {
      pet.followed = !pet.followed;
    }
    app.persistLocal();
    await api.request('POST', `/api/pets/${encodeURIComponent(petId)}/follow`);
    await this.loadSocialDetails();
    this.refreshView();
    wx.showToast({ title: pet && pet.followed ? '已关注毛孩子' : '已取消关注', icon: 'none' });
  },

  /* 更改自己的头像照片与昵称 */
  onChangeMyAvatar() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const path = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!path) return;
        wx.showLoading({ title: '上传头像中...' });
        const up = await api.uploadFile(path);
        wx.hideLoading();
        if (!up || !up.ok || !up.url) {
          wx.showToast({ title: (up && up.error) || '头像上传失败', icon: 'none' });
          return;
        }
        await this.saveMyProfile({
          avatar: up.url,
          serverAvatar: up.serverPath || up.url
        });
      }
    });
  },

  onOpenEditProfile() {
    const me = app.getCurrentUser();
    app.setTabBarHidden(this, true);
    this.setData({
      showEditProfileSheet: true,
      editProfile: {
        avatar: me.avatar,
        serverAvatar: me.avatar,
        nickname: me.nickname
      }
    });
  },

  onChooseMyAvatarInSheet() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const path = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!path) return;
        wx.showLoading({ title: '上传头像中...' });
        const up = await api.uploadFile(path);
        wx.hideLoading();
        if (up && up.ok && up.url) {
          this.setData({
            'editProfile.avatar': up.url,
            'editProfile.serverAvatar': up.serverPath || up.url
          });
        } else {
          wx.showToast({ title: (up && up.error) || '头像上传失败', icon: 'none' });
        }
      }
    });
  },

  onPickProfilePresetAvatar(e) {
    const url = e.currentTarget.dataset.url;
    this.setData({
      'editProfile.avatar': url,
      'editProfile.serverAvatar': url
    });
  },

  onEditNickInput(e) {
    this.setData({ 'editProfile.nickname': e.detail.value });
  },

  async onSubmitProfileEdit() {
    const ep = this.data.editProfile;
    const nick = (ep.nickname || '').trim();
    if (!nick) {
      wx.showToast({ title: '昵称不能为空', icon: 'none' });
      return;
    }
    const err = app.checkContentSafety(nick);
    if (err) {
      wx.showToast({ title: err, icon: 'none' });
      return;
    }
    const ok = await this.saveMyProfile({
      avatar: ep.avatar,
      serverAvatar: ep.serverAvatar || ep.avatar,
      nickname: nick
    });
    if (ok) {
      this.setData({ showEditProfileSheet: false });
      app.setTabBarHidden(this, false);
    }
  },

  async saveMyProfile(patch) {
    const me = app.getCurrentUser();
    const res = await api.request('PUT', '/api/me/profile', {
      avatar: patch.serverAvatar || patch.avatar,
      nickname: patch.nickname
    });
    if (res && res.httpStatus >= 400) {
      wx.showToast({ title: res.error || '资料保存失败', icon: 'none' });
      return false;
    }
    if (me) {
      if (patch.avatar) me.avatar = patch.avatar;
      if (patch.nickname) me.nickname = patch.nickname;
    }
    const store = app.getStore();
    if (store.currentUser) {
      if (patch.avatar) store.currentUser.avatar = patch.avatar;
      if (patch.nickname) store.currentUser.nickname = patch.nickname;
    }
    app.persistLocal();
    app.notifyListeners();
    this.refreshView();
    wx.showToast({ title: '✓ 个人头像与资料已更新', icon: 'success' });
    return true;
  },

  onJumpWalkTeam(e) {
    wx.navigateTo({ url: `/pages/events/index?tab=teams&openTeam=${e.currentTarget.dataset.teamId}` });
  },

  async onLogWalkNow() {
    const activePet = app.getActivePet();
    const rec = {
      id: 'wr_' + Date.now(),
      date: '刚刚打卡',
      petName: activePet.name,
      park: `${this.data.currentCity}·天鹅湖阳光草坪`,
      distanceKm: 2.5,
      durationMin: 36,
      buddiesText: '同城偶遇宠友'
    };
    app.getStore().walkRecords.unshift(rec);
    app.persistLocal();
    await api.request('POST', '/api/walk-records', rec);
    this.refreshView();
    wx.showToast({ title: '🐾 今日遛弯已打卡！', icon: 'success' });
  },

  /* 30 秒极速建档逻辑 */
  onOpenOnboardSheet() {
    app.setTabBarHidden(this, true);
    this.setData({ showOnboardSheet: true });
  },

  onCloseSheets() {
    app.setTabBarHidden(this, false);
    this.setData({
      showOnboardSheet: false,
      showDeleteSheet: false,
      showEditProfileSheet: false
    });
  },

  onChoosePetAvatar() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const path = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!path) return;
        wx.showLoading({ title: '上传头像中...' });
        const up = await api.uploadFile(path);
        wx.hideLoading();
        if (up && up.ok && up.url) {
          this.setData({ 'onboard.avatar': up.url });
        } else {
          wx.showToast({ title: (up && up.error) || '头像上传失败', icon: 'none' });
        }
      }
    });
  },

  onPickPresetAvatar(e) {
    this.setData({ 'onboard.avatar': e.currentTarget.dataset.url });
  },

  onOnboardName(e) {
    this.setData({ 'onboard.name': e.detail.value });
  },

  onOnboardBreed(e) {
    this.setData({ 'onboard.breed': e.detail.value });
  },

  onOnboardSpecies(e) {
    const sp = e.currentTarget.dataset.sp;
    this.setData({
      'onboard.species': sp,
      'onboard.breed': sp === 'cat' ? '英国短毛猫' : '柴犬'
    });
  },

  onOnboardGender(e) {
    this.setData({ 'onboard.gender': e.currentTarget.dataset.gd });
  },

  onToggleOnboardTag(e) {
    const tag = e.currentTarget.dataset.tag;
    const list = (this.data.onboard.tags || []).slice();
    const idx = list.indexOf(tag);
    if (idx !== -1) {
      list.splice(idx, 1);
    } else if (list.length < 3) {
      list.push(tag);
    } else {
      wx.showToast({ title: '最多选 3 个代表性格哦', icon: 'none' });
      return;
    }
    this.setData({ 'onboard.tags': list });
  },

  async onSubmitCreatePet() {
    const ob = this.data.onboard;
    const name = (ob.name || '').trim() || '小豆包';
    const breed = (ob.breed || '').trim() || '柴犬';
    const newId = 'pet_' + Date.now();
    const tags = ob.tags.length ? ob.tags : ['元气满满', '温顺亲人'];

    const newPet = {
      id: newId,
      user_id: app.globalData.currentUserId,
      name,
      species: ob.species,
      breed,
      gender: ob.gender,
      ageText: '1岁',
      birthday: '2025-12-01',
      tags,
      vaccine_verified: true,
      neutered: true,
      leash_habit: true,
      avatar: ob.avatar,
      markerIcon: api.toAvatarThumb(ob.avatar),
      is_default: false,
      bio: `大家好呀，我是刚加入爪友圈的${breed}「${name}」，多多关照！`,
      album: [ob.avatar],
      fuzzyLat: 31.8162,
      fuzzyLng: 117.2234,
      fuzzyDistanceM: 0
    };

    const store = app.getStore();
    store.pets.unshift(newPet);
    store.preferences.activePetId = newId;
    app.persistLocal();
    await api.request('POST', '/api/pets', {
      id: newId,
      name,
      species: ob.species,
      breed,
      gender: ob.gender,
      tags,
      avatar: ob.avatar
    });

    this.setData({ showOnboardSheet: false, 'onboard.name': '' });
    app.setTabBarHidden(this, false);
    this.refreshView();
    wx.showToast({ title: `🎉「${name}」名片已生成！`, icon: 'success' });
  },

  /* 隐私与合规设置 */
  onToggleStrangerWalk(e) {
    const v = Boolean(e.detail.value);
    app.getStore().preferences.privacyStrangerWalk = v;
    app.persistLocal();
    api.request('PUT', '/api/me/preferences', { privacyStrangerWalk: v });
  },

  onToggleShowVaccine(e) {
    const v = Boolean(e.detail.value);
    app.getStore().preferences.privacyShowVaccine = v;
    app.persistLocal();
    api.request('PUT', '/api/me/preferences', { privacyShowVaccine: v });
  },

  async onUnblockUser(e) {
    const uid = e.currentTarget.dataset.uid;
    const store = app.getStore();
    store.blacklist = (store.blacklist || []).filter((b) => b.userId !== uid);
    app.persistLocal();
    await api.request('DELETE', `/api/blacklist/${encodeURIComponent(uid)}`);
    this.refreshView();
    wx.showToast({ title: '已移出黑名单', icon: 'none' });
  },

  onQuickReportDemo() {
    const reasons = ['微商营销广告', '不文明养宠（拒不牵绳）', '疑似虐宠不当行为'];
    wx.showActionSheet({
      itemList: reasons,
      success: async (res) => {
        const reason = reasons[res.tapIndex];
        app.getStore().reports.unshift({
          id: 'rp_' + Date.now(),
          targetName: '示例违规动态',
          reason,
          time: '刚刚提交'
        });
        app.persistLocal();
        await api.request('POST', '/api/reports', { targetName: '示例违规动态', reason });
        this.refreshView();
        wx.showToast({ title: '举报工单已生成', icon: 'none' });
      }
    });
  },

  async onResetDemoData() {
    await app.resetAllData();
    this.refreshView();
    wx.showToast({ title: '已恢复初始种子数据', icon: 'success' });
  },

  onOpenLegalDoc(e) {
    const t = e.currentTarget.dataset.type || 'privacy';
    wx.navigateTo({ url: `/pages/legal/index?type=${t}` });
  },

  async onSwitchDevAccount(e) {
    const account = e.currentTarget.dataset.account || 'u_me';
    wx.showLoading({ title: '切换 JWT 账号中...' });
    const res = await app.loginWithWeChat(account);
    wx.hideLoading();
    if (!res || !res.ok) {
      wx.showToast({ title: '请先启动本地 Python 后端服务', icon: 'none' });
      return;
    }
    this.setData({ subPage: '' });
    if (res.isNewUser || Number(res.user.petCount || 0) === 0) {
      app.setTabBarHidden(this, true);
      this.setData({ showOnboardSheet: true });
    }
    this.refreshView();
    wx.showToast({ title: `已登录为「${res.user.nickname}」`, icon: 'none' });
  },

  onOpenDeleteSheet() {
    app.setTabBarHidden(this, true);
    this.setData({ showDeleteSheet: true, deleteConfirmWord: '' });
  },

  onDeleteWordInput(e) {
    this.setData({ deleteConfirmWord: e.detail.value });
  },

  async onConfirmDeleteAccount() {
    if ((this.data.deleteConfirmWord || '').trim() !== '确认注销') {
      wx.showToast({ title: '请输入「确认注销」四个字', icon: 'none' });
      return;
    }
    app.getStore().preferences.accountDeletedDemo = true;
    app.persistLocal();
    await api.request('POST', '/api/account/delete');
    this.setData({ showDeleteSheet: false });
    app.setTabBarHidden(this, false);
    this.refreshView();
    wx.showToast({ title: '已受理注销（7天冷静期）', icon: 'none' });
  },

  async onRestoreAccount() {
    app.getStore().preferences.accountDeletedDemo = false;
    app.persistLocal();
    await api.request('POST', '/api/account/restore');
    this.refreshView();
    wx.showToast({ title: '账号已恢复', icon: 'success' });
  }
});
