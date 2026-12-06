const app = getApp();
const api = require('../../utils/api');

const DEFAULT_CENTER = { lat: 31.8162, lng: 117.2234 };

function calcMeters(lat1, lng1, lat2, lng2) {
  const r = 6371000;
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
}

Page({
  data: {
    currentCity: '合肥',
    userLocation: DEFAULT_CENTER,
    locationLabel: '合肥·天鹅湖片区',
    locationModeText: '腾讯地图',
    locating: false,
    isLiveTracking: false,
    activeParkId: '',
    viewMode: 'split',
    speciesFilter: 'all',
    speciesTabs: [
      { key: 'all', label: '全部宠友' },
      { key: 'dog', label: '🐶 狗狗' },
      { key: 'cat', label: '🐱 猫咪' },
      { key: 'walking', label: '🌿 同城遛弯' }
    ],
    sortBy: 'distance',
    vaccineOnly: false,
    mapCenter: DEFAULT_CENTER,
    mapScale: 15,
    markers: [],
    circles: [],
    nearbyPets: [],
    selectedPet: null,
    scrollIntoId: '',
    myPets: [],
    parks: [],
    timeOptions: ['今天 17:30', '今晚 19:30', '周六 15:00', '周日 16:30'],
    walkSheet: {
      visible: false,
      targetPet: null,
      myPetId: '',
      walkTime: '今天 17:30',
      walkPark: '天鹅湖公园南草坪',
      note: '',
      sentResult: null
    }
  },

  onLoad() {
    this._syncFn = () => this.refreshView();
    app.subscribe(this._syncFn);
    if (wx.createMapContext) {
      this.mapCtx = wx.createMapContext('nearbyMap', this);
    }
    this.locateMe(true);
  },

  onUnload() {
    app.unsubscribe(this._syncFn);
    this.stopLiveTracking();
    app.setTabBarHidden(this, false);
  },

  onHide() {
    app.setTabBarHidden(this, false);
  },

  onShow() {
    app.syncTabBar(this, 1);
    app.setTabBarHidden(this, Boolean(this.data.walkSheet && this.data.walkSheet.visible));
    const focusId = app.globalData.focusNearbyPetId || '';
    const autoInvite = Boolean(app.globalData.autoOpenWalkInvite);
    app.globalData.focusNearbyPetId = '';
    app.globalData.autoOpenWalkInvite = false;

    this.refreshView(focusId);
    if (focusId && autoInvite) {
      this.openWalkSheetForPet(focusId);
    }
  },

  noop() {},

  refreshView(preferPetId) {
    const store = app.getStore();
    const curLoc = this.data.userLocation || DEFAULT_CENTER;
    const myPets = app.getMyPets();
    const activePet = app.getActivePet();

    const list = (store.pets || [])
      .filter((p) => p.user_id !== app.globalData.currentUserId && p.fuzzyDistanceM > 0 && !app.isBlocked(p.user_id))
      .map((p) => {
        const dist = (p.fuzzyLat && p.fuzzyLng)
          ? Math.max(200, calcMeters(curLoc.lat, curLoc.lng, p.fuzzyLat, p.fuzzyLng))
          : p.fuzzyDistanceM;
        return Object.assign({}, p, { fuzzyDistanceM: dist });
      })
      .filter((p) => {
        if (this.data.speciesFilter === 'dog' && p.species !== 'dog') return false;
        if (this.data.speciesFilter === 'cat' && p.species !== 'cat') return false;
        if (this.data.speciesFilter === 'walking' && !p.isWalkingNow) return false;
        if (this.data.vaccineOnly && !p.vaccine_verified) return false;
        return true;
      })
      .sort((a, b) => {
        if (this.data.sortBy === 'active') return a.activeMinutesAgo - b.activeMinutesAgo;
        return a.fuzzyDistanceM - b.fuzzyDistanceM;
      })
      .map((p, idx) => {
        const owner = app.getUserById(p.user_id);
        return Object.assign({}, p, {
          markerNumId: idx + 1,
          ownerName: owner ? owner.nickname : '同城宠友'
        });
      });

    const curSelId = preferPetId || (this.data.selectedPet && this.data.selectedPet.id) || (list[0] && list[0].id);
    const selectedPet = list.find((x) => x.id === curSelId) || list[0] || null;

    /* 构建微信原生 <map> markers（含我的实时模糊定位中心点 + 附近宠物大头针） */
    const markers = [
      {
        id: 999,
        latitude: curLoc.lat,
        longitude: curLoc.lng,
        iconPath: activePet.markerIcon || '/assets/avatars/golden_park.jpg',
        width: 36,
        height: 36,
        callout: {
          content: `📍 我·${activePet.name}（200-500m模糊保护）`,
          color: '#FFFFFF',
          fontSize: 11,
          borderRadius: 10,
          bgColor: '#FF7A3D',
          padding: 5,
          display: 'ALWAYS'
        }
      }
    ];

    list.forEach((pet) => {
      const isSel = selectedPet && selectedPet.id === pet.id;
      markers.push({
        id: pet.markerNumId,
        latitude: pet.fuzzyLat || (curLoc.lat + 0.002),
        longitude: pet.fuzzyLng || (curLoc.lng + 0.002),
        iconPath: pet.markerIcon || pet.avatar,
        width: isSel ? 44 : 36,
        height: isSel ? 44 : 36,
        callout: {
          content: `${pet.name} ${pet.gender === 'male' ? '♂' : '♀'} · ~${pet.fuzzyDistanceM}m`,
          color: isSel ? '#FFFFFF' : '#2C2623',
          fontSize: 11,
          borderRadius: 10,
          bgColor: isSel ? '#FF7A3D' : '#FFFFFF',
          padding: 5,
          display: 'ALWAYS'
        }
      });
    });

    const circles = [
      {
        latitude: curLoc.lat,
        longitude: curLoc.lng,
        radius: 380,
        color: '#FF7A3D66',
        fillColor: '#FF7A3D14',
        strokeWidth: 1
      }
    ];

    this.setData({
      currentCity: (store.preferences && store.preferences.currentCity) || '合肥',
      locationLabel: this.data.locationLabel || (store.preferences && store.preferences.lastAddress) || '合肥·天鹅湖片区',
      myPets,
      parks: app.globalData.parks,
      nearbyPets: list,
      selectedPet,
      markers,
      circles,
      mapCenter: selectedPet && preferPetId
        ? { lat: selectedPet.fuzzyLat || curLoc.lat, lng: selectedPet.fuzzyLng || curLoc.lng }
        : curLoc
    });
    app.syncTabBar(this, 1);
  },

  onSetViewMode(e) {
    this.setData({ viewMode: e.currentTarget.dataset.mode });
  },

  onSetSpecies(e) {
    this.setData({ speciesFilter: e.currentTarget.dataset.key }, () => this.refreshView());
  },

  onSetSort(e) {
    this.setData({ sortBy: e.currentTarget.dataset.sort }, () => this.refreshView());
  },

  onToggleVaccineOnly() {
    this.setData({ vaccineOnly: !this.data.vaccineOnly }, () => this.refreshView());
  },

  onZoomIn() {
    this.setData({ mapScale: Math.min(18, this.data.mapScale + 1) });
  },

  onZoomOut() {
    this.setData({ mapScale: Math.max(12, this.data.mapScale - 1) });
  },

  onLocateMe(e) {
    const silent = e === true;
    this.locateMe(silent);
  },

  locateMe(silent) {
    if (!wx.getLocation) {
      this.applyCoordinates(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng, '腾讯地图', '合肥·天鹅湖片区', silent);
      return;
    }
    this.setData({ locating: true });
    wx.getLocation({
      type: 'gcj02',
      isHighAccuracy: true,
      success: (res) => {
        this.applyCoordinates(res.latitude, res.longitude, '已定位', '', silent);
        if (this.mapCtx && this.mapCtx.moveToLocation) {
          try { this.mapCtx.moveToLocation(); } catch (err) {}
        }
      },
      fail: () => {
        this.setData({ locating: false });
        this.applyCoordinates(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng, '天鹅湖演示点', '合肥·天鹅湖片区', true);
        if (!silent) {
          wx.showModal({
            title: '开启实时定位权限',
            content: '请在右上角设置中开启位置信息授权，或在模拟器底栏设置当前经纬度；当前已为你定位到「合肥·天鹅湖片区」。',
            confirmText: '去设置',
            confirmColor: '#FF7A3D',
            success: (r) => {
              if (r.confirm && wx.openSetting) {
                wx.openSetting();
              }
            }
          });
        }
      }
    });
  },

  async applyCoordinates(lat, lng, modeText, customLabel, silent) {
    const loc = { lat: Number(lat), lng: Number(lng) };
    let nextLabel = customLabel || `实时定位 (${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)})`;
    let nextCity = this.data.currentCity;

    const store = app.getStore();
    if (store.preferences) {
      store.preferences.lastLat = loc.lat;
      store.preferences.lastLng = loc.lng;
    }

    const res = await api.request('PUT', '/api/me/location', {
      lat: loc.lat,
      lng: loc.lng,
      address: customLabel || undefined
    });

    if (res && res.ok) {
      if (res.location) {
        nextCity = res.location.city || nextCity;
        nextLabel = customLabel || res.location.address || nextLabel;
        if (store.preferences) {
          store.preferences.currentCity = nextCity;
          store.preferences.lastAddress = nextLabel;
        }
      }
      if (Array.isArray(res.parks) && res.parks.length) {
        app.globalData.parks = res.parks;
      }
    } else if (customLabel && store.preferences) {
      store.preferences.lastAddress = customLabel;
    }

    app.persistLocal();
    this.setData({
      locating: false,
      userLocation: loc,
      mapCenter: loc,
      mapScale: 15,
      currentCity: nextCity,
      locationLabel: nextLabel,
      locationModeText: modeText || '腾讯地图'
    }, () => this.refreshView());

    if (!silent) {
      wx.showToast({ title: `📍 ${nextLabel}`, icon: 'none' });
    }
  },

  onToggleLiveTracking() {
    if (this.data.isLiveTracking) {
      this.stopLiveTracking();
      wx.showToast({ title: '已关闭实时位置追踪', icon: 'none' });
      return;
    }
    if (!wx.startLocationUpdate || !wx.onLocationChange) {
      wx.showToast({ title: '当前基础库不支持持续位置监听', icon: 'none' });
      return;
    }
    this._lastTrackAt = 0;
    this._onLocChange = (res) => {
      const now = Date.now();
      if (now - (this._lastTrackAt || 0) < 6000) return;
      this._lastTrackAt = now;
      this.applyCoordinates(res.latitude, res.longitude, '实时追踪中', '', true);
    };
    wx.startLocationUpdate({
      success: () => {
        wx.onLocationChange(this._onLocChange);
        this.setData({ isLiveTracking: true, locationModeText: '实时追踪中' });
        wx.showToast({ title: '📡 已开启实时定位追踪', icon: 'none' });
      },
      fail: () => {
        this.setData({ isLiveTracking: false });
        this.locateMe(false);
      }
    });
  },

  stopLiveTracking() {
    if (this._onLocChange && wx.offLocationChange) {
      try { wx.offLocationChange(this._onLocChange); } catch (err) {}
      this._onLocChange = null;
    }
    if (this.data.isLiveTracking && wx.stopLocationUpdate) {
      try { wx.stopLocationUpdate(); } catch (err) {}
    }
    if (this.data.isLiveTracking) {
      this.setData({ isLiveTracking: false, locationModeText: '已定位' });
    }
  },

  onChooseTencentLocation() {
    if (!wx.chooseLocation) {
      wx.showToast({ title: '请在微信客户端使用地图选点', icon: 'none' });
      return;
    }
    wx.chooseLocation({
      latitude: this.data.userLocation.lat,
      longitude: this.data.userLocation.lng,
      success: (res) => {
        const label = res.name || res.address || '腾讯地图选点';
        this.applyCoordinates(res.latitude, res.longitude, '地图选点', label, false);
      },
      fail: () => {
        wx.showToast({ title: '可点右侧公园快速聚焦', icon: 'none' });
      }
    });
  },

  onFocusPark(e) {
    const pid = e.currentTarget.dataset.id;
    const park = (this.data.parks || []).find((p) => p.id === pid);
    if (!park) return;
    this.setData({ activeParkId: pid });
    this.applyCoordinates(park.lat, park.lng, '公园定位', park.name, false);
  },

  onResetCenter() {
    this.locateMe(false);
  },

  /* 地图大头针点击 -> 联动滚动高亮下方列表对应卡片 */
  onMarkerTap(e) {
    const markerId = Number(e.detail.markerId);
    if (markerId === 999) return;
    const hit = this.data.nearbyPets.find((p) => p.markerNumId === markerId);
    if (!hit) return;
    this.refreshView(hit.id);
    this.setData({ scrollIntoId: 'petcard_' + hit.id });
  },

  /* 列表卡片点击 -> 联动聚焦地图大头针 */
  onFocusPetCard(e) {
    const petId = e.currentTarget.dataset.petId;
    this.refreshView(petId);
  },

  onOpenPetProfile(e) {
    const petId = e.currentTarget.dataset.petId;
    wx.navigateTo({ url: `/pages/pet-profile/index?petId=${petId}` });
  },

  onOpenWalkSheet(e) {
    this.openWalkSheetForPet(e.currentTarget.dataset.petId);
  },

  openWalkSheetForPet(petId) {
    const target = app.getPetById(petId) || this.data.nearbyPets[0];
    const activePet = app.getActivePet();
    if (!target) return;

    app.setTabBarHidden(this, true);
    this.setData({
      walkSheet: {
        visible: true,
        targetPet: target,
        myPetId: activePet.id,
        walkTime: '今天 17:30',
        walkPark: target.walkSpot || '天鹅湖公园南草坪',
        note: `嗨 ${target.name}！我是 ${activePet.name}，性格温顺且全程牵绳，一起去草坪跑跑呀~`,
        sentResult: null
      }
    });
  },

  onCloseWalkSheet() {
    app.setTabBarHidden(this, false);
    this.setData({ 'walkSheet.visible': false });
  },

  onPickWalkMyPet(e) {
    this.setData({ 'walkSheet.myPetId': e.currentTarget.dataset.petId });
  },

  onPickWalkTime(e) {
    this.setData({ 'walkSheet.walkTime': e.currentTarget.dataset.time });
  },

  onPickWalkPark(e) {
    this.setData({ 'walkSheet.walkPark': e.currentTarget.dataset.park });
  },

  onWalkNoteInput(e) {
    this.setData({ 'walkSheet.note': e.detail.value });
  },

  async onSubmitWalkInvite() {
    const ws = this.data.walkSheet;
    const target = ws.targetPet;
    const myPet = app.getPetById(ws.myPetId) || app.getActivePet();
    const note = (ws.note || '').trim() || '一起去草坪遛弯放电呀~';
    const msgId = 'im_walk_' + Date.now();

    /* 体验微信订阅消息授权（正式上线替换为后台申请的模板 ID） */
    if (wx.requestSubscribeMessage) {
      try {
        wx.requestSubscribeMessage({ tmplIds: ['DEMO_WALK_INVITE_TMPL'], complete() {} });
      } catch (err) {}
    }

    const store = app.getStore();
    let conv = (store.conversations || []).find((c) => !c.isGroup && c.targetPetId === target.id);
    if (!conv) {
      conv = {
        id: 'conv_' + target.id,
        isGroup: false,
        targetPetId: target.id,
        targetUserId: target.user_id,
        title: target.name,
        gender: target.gender,
        avatar: target.avatar,
        unreadCount: 1,
        updatedText: '刚刚',
        scheduleBanner: '',
        messages: []
      };
      store.conversations.unshift(conv);
    }

    conv.messages.push({
      id: msgId,
      sender: 'me',
      myPetName: myPet.name,
      msg_type: 'walk_invite',
      walkTime: ws.walkTime,
      walkLocation: ws.walkPark,
      note,
      inviteStatus: 'pending',
      created_at: '刚刚'
    });
    conv.updatedText = '刚刚';
    conv.unreadCount = Number(conv.unreadCount || 0) + 1;
    app.persistLocal();

    await api.request('POST', '/api/walk-invites', {
      msg_id: msgId,
      target_pet_id: target.id,
      my_pet_id: myPet.id,
      walk_time: ws.walkTime,
      walk_location: ws.walkPark,
      note
    });

    this.setData({
      'walkSheet.sentResult': {
        convId: conv.id,
        msgId,
        myPetName: myPet.name,
        walkTime: ws.walkTime,
        walkPark: ws.walkPark,
        note,
        simReply: ''
      }
    });
    app.syncTabBar(this, 1);
    wx.showToast({ title: '约遛卡片已发出！', icon: 'none' });
  },

  async onSimWalkReply(e) {
    const reply = e.currentTarget.dataset.reply;
    const sr = this.data.walkSheet.sentResult;
    if (!sr) return;

    const store = app.getStore();
    const conv = (store.conversations || []).find((c) => c.id === sr.convId);
    if (conv) {
      const msg = (conv.messages || []).find((m) => m.id === sr.msgId);
      if (msg) msg.inviteStatus = reply;
      if (reply === 'accepted') {
        conv.scheduleBanner = `📅 已达成约遛：${sr.walkTime} · ${sr.walkPark}`;
        conv.messages.push({
          id: 'im_ok_' + Date.now(),
          sender: 'them',
          msg_type: 'text',
          content: `好呀好呀！我已点击接受，${sr.walkTime} 在 ${sr.walkPark} 不见不散🐾`,
          created_at: '刚刚'
        });
      }
    }
    app.persistLocal();
    await api.request('POST', `/api/messages/${encodeURIComponent(sr.msgId)}/walk-decision`, {
      convId: sr.convId,
      reply,
      activePetName: sr.myPetName
    });

    this.setData({ 'walkSheet.sentResult.simReply': reply });
  },

  onGoToChatFromWalk() {
    const sr = this.data.walkSheet.sentResult;
    app.setTabBarHidden(this, false);
    this.setData({ 'walkSheet.visible': false });
    if (sr && sr.convId) {
      wx.navigateTo({ url: `/pages/chat/index?convId=${sr.convId}` });
    }
  }
});
