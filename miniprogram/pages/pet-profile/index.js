const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    petId: '',
    pet: {},
    owner: {},
    isMine: false,
    petPosts: [],
    album: [],
    activeTab: 'posts',
    showPoster: false,
    posterTheme: 'warm',
    posterSlogan: ''
  },

  onLoad(options) {
    const petId = (options && options.petId) || app.getActivePet().id;
    const showPoster = Boolean(options && options.poster === '1');
    this.setData({ petId, showPoster }, () => this.refreshView());
  },

  refreshView() {
    const store = app.getStore();
    const pet = app.getPetById(this.data.petId) || app.getActivePet();
    const owner = app.getUserById(pet.user_id) || app.getCurrentUser();
    const isMine = pet.user_id === app.globalData.currentUserId;
    const petPosts = (store.posts || []).filter((p) => p.pet_id === pet.id);
    const album = (pet.album && pet.album.length) ? pet.album : [pet.avatar];

    this.setData({
      pet,
      owner,
      isMine,
      petPosts,
      album,
      posterTheme: (store.preferences && store.preferences.datingPosterTheme) || 'warm',
      posterSlogan: this.data.posterSlogan || (store.preferences && store.preferences.datingPosterSlogan) || pet.bio
    });
  },

  onGoBack() {
    app.navigateBackSafe('/pages/home/index');
  },

  onChangePetPhoto() {
    if (!this.data.isMine) return;
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const path = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!path) return;
        wx.showLoading({ title: '上传照片中...' });
        const up = await api.uploadFile(path);
        wx.hideLoading();
        if (!up || !up.ok || !up.url) {
          wx.showToast({ title: (up && up.error) || '照片上传失败', icon: 'none' });
          return;
        }
        const newUrl = up.url;
        const pet = app.getPetById(this.data.pet.id);
        if (pet) {
          pet.avatar = newUrl;
          pet.markerIcon = api.toAvatarThumb(newUrl);
          if (!Array.isArray(pet.album)) pet.album = [];
          if (pet.album.indexOf(newUrl) === -1) pet.album.unshift(newUrl);
        }
        app.persistLocal();
        await api.request('PUT', `/api/pets/${encodeURIComponent(this.data.pet.id)}`, {
          avatar: up.serverPath || newUrl
        });
        app.notifyListeners();
        this.refreshView();
        wx.showToast({ title: '🎉 毛孩子萌照已更新！', icon: 'success' });
      }
    });
  },

  onPreviewAvatar() {
    wx.previewImage({ urls: [this.data.pet.avatar], current: this.data.pet.avatar });
  },

  onPreviewAlbum(e) {
    wx.previewImage({ urls: this.data.album, current: e.currentTarget.dataset.current });
  },

  onSwitchSubTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab });
  },

  onTogglePosterPanel() {
    this.setData({ showPoster: !this.data.showPoster });
  },

  onPickTheme(e) {
    const theme = e.currentTarget.dataset.theme;
    this.setData({ posterTheme: theme });
    app.getStore().preferences.datingPosterTheme = theme;
    app.persistLocal();
    api.request('PUT', '/api/me/preferences', { datingPosterTheme: theme });
  },

  onSloganInput(e) {
    this.setData({ posterSlogan: e.detail.value });
    app.getStore().preferences.datingPosterSlogan = e.detail.value;
    app.persistLocal();
  },

  async onSetAsActivePet() {
    await app.switchActivePet(this.data.pet.id);
    wx.showToast({ title: `已切为「${this.data.pet.name}」出场`, icon: 'none' });
  },

  onToggleFollow() {
    const pet = app.getPetById(this.data.pet.id);
    if (!pet) return;
    pet.followed = !pet.followed;
    app.persistLocal();
    api.request('POST', `/api/pets/${encodeURIComponent(pet.id)}/follow`);
    this.refreshView();
    wx.showToast({ title: pet.followed ? '已关注毛孩子' : '已取消关注', icon: 'none' });
  },

  onInviteWalk() {
    app.globalData.focusNearbyPetId = this.data.pet.id;
    app.globalData.autoOpenWalkInvite = true;
    wx.switchTab({ url: '/pages/nearby/index' });
  },

  onReportPet() {
    const reasons = ['微商营销 / 虚假广告', '不文明养宠（拒不牵绳）', '疑似虐待动物', '低俗不当内容'];
    wx.showActionSheet({
      itemList: reasons,
      success: async (res) => {
        const reason = reasons[res.tapIndex];
        const store = app.getStore();
        store.reports.unshift({
          id: 'rp_' + Date.now(),
          targetName: this.data.pet.name,
          reason,
          time: '刚刚提交'
        });
        app.persistLocal();
        await api.request('POST', '/api/reports', {
          targetUid: this.data.pet.user_id,
          targetName: this.data.pet.name,
          reason
        });
        wx.showToast({ title: '举报已受理，24h内复核', icon: 'none' });
      }
    });
  },

  onBlockOwner() {
    wx.showModal({
      title: '拉黑该宠主',
      content: `拉黑后将不再看到「${this.data.pet.name}」的动态、位置与私聊消息，可在「我的-设置」中移除。`,
      confirmColor: '#C2185B',
      success: async (res) => {
        if (!res.confirm) return;
        const store = app.getStore();
        if (!app.isBlocked(this.data.pet.user_id)) {
          store.blacklist.unshift({
            userId: this.data.pet.user_id,
            nickname: this.data.pet.name,
            reason: '档案页主动拉黑',
            blockedAt: '2026-12-06'
          });
          app.persistLocal();
          await api.request('POST', '/api/blacklist', {
            userId: this.data.pet.user_id,
            nickname: this.data.pet.name
          });
        }
        wx.showToast({ title: '已加入黑名单', icon: 'none' });
        setTimeout(() => wx.navigateBack(), 600);
      }
    });
  },

  /* 微信原生 Canvas 2D 绘制并保存到手机系统相册 */
  onSavePosterToAlbum() {
    wx.showLoading({ title: '生成高清海报...' });
    const query = wx.createSelectorQuery();
    query.select('#posterCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) {
          wx.hideLoading();
          wx.showToast({ title: '画布初始化失败', icon: 'none' });
          return;
        }
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = 2;
        const w = 360;
        const h = 490;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.scale(dpr, dpr);

        const colors = {
          warm: ['#FF8A4C', '#FFF3E8', '#FF7A3D'],
          meadow: ['#589A67', '#EAF5EC', '#2E7D32'],
          blossom: ['#F0789C', '#FCE8EF', '#C2185B']
        }[this.data.posterTheme] || ['#FF8A4C', '#FFF3E8', '#FF7A3D'];

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, colors[0]);
        grad.addColorStop(1, colors[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(22, 54, w - 44, h - 80);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText('🐾 爪友圈 · 毛孩子相亲交友名片', 24, 36);

        const pet = this.data.pet;
        const finishExport = () => {
          ctx.fillStyle = '#2C2623';
          ctx.font = 'bold 20px sans-serif';
          ctx.fillText(`你好呀，我是「${pet.name}」`, 40, 276);

          ctx.fillStyle = colors[2];
          ctx.font = 'bold 13px sans-serif';
          ctx.fillText(`${pet.breed} · ${pet.ageText} · ${pet.vaccine_verified ? '✓ 疫苗已认证' : ''}`, 40, 302);

          ctx.fillStyle = '#4A423E';
          ctx.font = '12px sans-serif';
          const slogan = String(this.data.posterSlogan || '').slice(0, 56);
          ctx.fillText('“' + slogan.slice(0, 22), 40, 336);
          if (slogan.length > 22) {
            ctx.fillText(slogan.slice(22, 44) + '”', 40, 356);
          }

          ctx.fillStyle = '#FF7A3D';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText('微信搜「爪友圈」小程序约我草坪奔跑吧！', 40, 428);

          wx.canvasToTempFilePath({
            canvas,
            success: (out) => {
              wx.hideLoading();
              wx.saveImageToPhotosAlbum({
                filePath: out.tempFilePath,
                success: () => {
                  wx.showToast({ title: '已保存到手机相册', icon: 'success' });
                },
                fail: () => {
                  /* 若开发者工具或权限未开，自动打开大图预览长按保存 */
                  wx.previewImage({ urls: [out.tempFilePath], current: out.tempFilePath });
                }
              });
            },
            fail: () => {
              wx.hideLoading();
              wx.showToast({ title: '海报导出失败', icon: 'none' });
            }
          });
        };

        const img = canvas.createImage();
        img.onload = () => {
          ctx.drawImage(img, 40, 72, w - 80, 174);
          finishExport();
        };
        img.onerror = finishExport;
        img.src = pet.avatar;
      });
  },

  onShareAppMessage() {
    return {
      title: `🐾 认识一下我家毛孩子「${this.data.pet.name}」（${this.data.pet.breed}）！`,
      path: `/pages/pet-profile/index?petId=${this.data.pet.id}`
    };
  }
});
