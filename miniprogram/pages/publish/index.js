const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    myPets: [],
    selectedPetId: '',
    content: '',
    mediaUrls: ['/assets/images/lawn_event.jpg'],
    sampleImgs: [
      '/assets/images/golden_park.jpg',
      '/assets/images/corgi_walk.jpg',
      '/assets/images/ragdoll_sun.jpg',
      '/assets/images/puppy_party.jpg'
    ],
    topicOptions: ['遛狗', '日常', '萌宠', '养宠经验', '合肥同城局'],
    selectedTopics: ['遛狗', '日常'],
    locationName: '合肥·天鹅湖公园南草坪',
    auditError: ''
  },

  onLoad() {
    const myPets = app.getMyPets();
    const activePet = app.getActivePet();
    if (!myPets.length) {
      wx.showModal({
        title: '先创建宠物名片',
        content: '发动态需要先拥有至少一只毛孩子身份名片哦，只需 30 秒即可建档！',
        confirmText: '去建档',
        confirmColor: '#FF7A3D',
        success: (res) => {
          if (res.confirm) {
            app.globalData.pendingOpenOnboard = true;
            wx.switchTab({ url: '/pages/profile/index' });
          } else {
            wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/home/index' }) });
          }
        }
      });
      return;
    }
    this.setData({
      myPets,
      selectedPetId: activePet ? activePet.id : ''
    });
  },

  onPickPet(e) {
    this.setData({ selectedPetId: e.currentTarget.dataset.petId });
  },

  onGoBack() {
    app.navigateBackSafe('/pages/home/index');
  },

  onContentInput(e) {
    this.setData({ content: e.detail.value, auditError: '' });
  },

  /* 调用微信原生相册/相机选择最多 9 张图或 15-60s 视频，并真实上传持久化 */
  onChooseMedia() {
    const remain = 9 - this.data.mediaUrls.length;
    if (remain <= 0) return;

    wx.chooseMedia({
      count: remain,
      mediaType: ['image', 'video'],
      sourceType: ['album', 'camera'],
      maxDuration: 60,
      success: async (res) => {
        const picked = (res.tempFiles || []).map((f) => f.tempFilePath || f.thumbTempFilePath).filter(Boolean);
        if (!picked.length) return;
        wx.showLoading({ title: '上传媒体中...' });
        const uploadedUrls = [];
        for (let i = 0; i < picked.length; i++) {
          const up = await api.uploadFile(picked[i]);
          if (up && up.ok && up.url) {
            uploadedUrls.push(up.url);
          } else if (up && up.error) {
            wx.showToast({ title: up.error, icon: 'none' });
          }
        }
        wx.hideLoading();
        if (uploadedUrls.length) {
          this.setData({
            mediaUrls: this.data.mediaUrls.concat(uploadedUrls).slice(0, 9)
          });
        }
      }
    });
  },

  onAddSampleImg(e) {
    if (this.data.mediaUrls.length >= 9) {
      wx.showToast({ title: '最多上传 9 张哦', icon: 'none' });
      return;
    }
    this.setData({
      mediaUrls: this.data.mediaUrls.concat([e.currentTarget.dataset.url])
    });
  },

  onRemoveMedia(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const list = this.data.mediaUrls.slice();
    list.splice(idx, 1);
    this.setData({ mediaUrls: list });
  },

  onPreviewMedia(e) {
    wx.previewImage({
      urls: this.data.mediaUrls,
      current: e.currentTarget.dataset.url
    });
  },

  onToggleTopic(e) {
    const tp = e.currentTarget.dataset.topic;
    const list = this.data.selectedTopics.slice();
    const i = list.indexOf(tp);
    if (i !== -1) {
      if (list.length > 1) list.splice(i, 1);
    } else {
      list.push(tp);
    }
    this.setData({ selectedTopics: list });
  },

  onChooseLocation() {
    const parks = app.globalData.parks.map((p) => '合肥·' + p.name);
    wx.showActionSheet({
      itemList: parks.concat(['打开系统地图选点 (wx.chooseLocation)']),
      success: (res) => {
        if (res.tapIndex < parks.length) {
          this.setData({ locationName: parks[res.tapIndex] });
        } else if (wx.chooseLocation) {
          wx.chooseLocation({
            success: (loc) => {
              if (loc && loc.name) this.setData({ locationName: loc.name });
            },
            fail: () => {}
          });
        }
      }
    });
  },

  async onSubmitPost() {
    const text = (this.data.content || '').trim();
    if (!text) {
      wx.showToast({ title: '写点毛孩子的新鲜事吧~', icon: 'none' });
      return;
    }

    /* 1. 本地预检 + 服务端内容安全 API 双重校验 */
    const localErr = app.checkContentSafety(text);
    if (localErr) {
      this.setData({ auditError: localErr });
      return;
    }

    const postId = 'post_' + Date.now();
    const store = app.getStore();
    const city = (store.preferences && store.preferences.currentCity) || '合肥';
    const mediaList = this.data.mediaUrls.length ? this.data.mediaUrls : ['/assets/images/lawn_event.jpg'];

    const res = await api.request('POST', '/api/posts', {
      id: postId,
      pet_id: this.data.selectedPetId,
      city,
      content: text,
      media_urls: mediaList,
      topic_tags: this.data.selectedTopics,
      location_name: this.data.locationName
    });

    if (res && res.auditBlocked) {
      this.setData({ auditError: res.error || '未通过内容安全检测' });
      return;
    }

    store.posts.unshift({
      id: postId,
      user_id: app.globalData.currentUserId,
      pet_id: this.data.selectedPetId,
      city,
      content: text,
      media_type: 'images',
      video_duration: '',
      media_urls: mediaList,
      topic_tags: this.data.selectedTopics,
      location_name: this.data.locationName,
      distance_text: '100m内',
      like_count: 1,
      liked: true,
      collect_count: 0,
      collected: false,
      share_count: 0,
      created_text: '刚刚',
      status: 'approved',
      comments: []
    });
    store.preferences.activePetId = this.data.selectedPetId;
    app.persistLocal();
    app.notifyListeners();

    wx.showToast({ title: '✨ 审核通过，已发布！', icon: 'success' });
    setTimeout(() => {
      wx.switchTab({ url: '/pages/home/index' });
    }, 500);
  }
});
