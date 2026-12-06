const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    subTab: 'activities',
    activePet: {},
    activities: [],
    groups: [],
    walkTeams: [],
    detailTeamId: '',
    detailTeam: null,
    routeMarkers: [],
    routePolyline: [],
    showCreateSheet: false,
    parks: [],
    maxOptions: [6, 8, 12],
    ruleOptions: ['需牵绳', '已打疫苗', '禁发情期', '备拾便袋'],
    createDraft: {
      title: '',
      park: '天鹅湖公园南草坪',
      startTime: '周日 16:00',
      maxMembers: 8,
      safetyTags: ['需牵绳', '已打疫苗', '禁发情期']
    }
  },

  onLoad(options) {
    const tab = (options && options.tab) || 'activities';
    const openTeam = (options && options.openTeam) || '';
    this.setData({ subTab: tab, detailTeamId: openTeam }, () => this.refreshView());
  },

  onShow() {
    this.refreshView();
  },

  noop() {},

  buildRouteOverlay(team) {
    const baseLat = team.lat || 31.8162;
    const baseLng = team.lng || 117.2234;
    const pts = [
      { latitude: baseLat - 0.0022, longitude: baseLng - 0.0025, label: '1.集合南草坪' },
      { latitude: baseLat + 0.0020, longitude: baseLng - 0.0028, label: '2.亲水木栈道' },
      { latitude: baseLat + 0.0024, longitude: baseLng + 0.0026, label: '3.阳光树林坡' },
      { latitude: baseLat - 0.0018, longitude: baseLng + 0.0029, label: '4.饮水补给点' },
      { latitude: baseLat - 0.0022, longitude: baseLng - 0.0025, label: '' }
    ];

    const markers = pts.slice(0, 4).map((p, i) => ({
      id: i + 1,
      latitude: p.latitude,
      longitude: p.longitude,
      iconPath: '/assets/icons/pin_orange.png',
      width: 28,
      height: 28,
      callout: {
        content: p.label,
        color: '#2C2623',
        fontSize: 11,
        borderRadius: 8,
        bgColor: '#FFFFFF',
        padding: 4,
        display: 'ALWAYS'
      }
    }));

    const polyline = [
      {
        points: pts.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
        color: '#FF7A3D',
        width: 4,
        dottedLine: true
      }
    ];
    return { markers, polyline };
  },

  refreshView() {
    const store = app.getStore();
    const activePet = app.getActivePet();

    const activities = (store.walk_teams || []).filter((x) => x.type === 'event');
    const walkTeams = (store.walk_teams || [])
      .filter((x) => x.type === 'walk')
      .map((t) => {
        const memberPets = (t.memberPetIds || []).map((pid) => app.getPetById(pid)).filter(Boolean);
        return Object.assign({}, t, { memberPets });
      });

    let detailTeam = null;
    let routeMarkers = [];
    let routePolyline = [];
    if (this.data.detailTeamId) {
      detailTeam = walkTeams.find((t) => t.id === this.data.detailTeamId) || null;
      if (detailTeam) {
        wx.setNavigationBarTitle({ title: '遛宠组队' });
        const ov = this.buildRouteOverlay(detailTeam);
        routeMarkers = ov.markers;
        routePolyline = ov.polyline;
      }
    } else {
      wx.setNavigationBarTitle({ title: '活动社群' });
    }

    this.setData({
      activePet,
      activities,
      groups: store.interestGroups || [],
      walkTeams,
      detailTeam,
      routeMarkers,
      routePolyline,
      parks: app.globalData.parks
    });
  },

  onSwitchTab(e) {
    this.setData({ subTab: e.currentTarget.dataset.tab });
  },

  onToggleEventSignup(e) {
    const eventId = e.currentTarget.dataset.eventId;
    const ev = (app.getStore().walk_teams || []).find((x) => x.id === eventId);
    if (!ev) return;
    ev.joined = !ev.joined;
    ev.current_members += ev.joined ? 1 : -1;
    app.persistLocal();
    api.request('POST', `/api/events/${encodeURIComponent(eventId)}/signup`, { petId: app.getActivePet().id });
    this.refreshView();
    wx.showToast({ title: ev.joined ? '🎉 报名成功！电子券已生效' : '已取消报名', icon: 'none' });
  },

  async onJoinOrEnterGroup(e) {
    const groupId = e.currentTarget.dataset.groupId;
    const store = app.getStore();
    const grp = (store.interestGroups || []).find((g) => g.id === groupId);
    if (!grp) return;
    const activePet = app.getActivePet();

    if (!grp.joined) {
      grp.joined = true;
      grp.membersCount += 1;
      app.persistLocal();
      api.request('POST', `/api/groups/${encodeURIComponent(groupId)}/join`, { activePetName: activePet.name });
      this.refreshView();
      wx.showToast({ title: '已加入小组！再点可进群聊', icon: 'none' });
      return;
    }

    await api.request('POST', `/api/groups/${encodeURIComponent(groupId)}/join`, { activePetName: activePet.name });
    let conv = (store.conversations || []).find((c) => c.id === grp.conversationId);
    if (!conv) {
      conv = {
        id: grp.conversationId,
        isGroup: true,
        title: '🐾 ' + grp.name,
        avatar: grp.avatar,
        unreadCount: 0,
        updatedText: '刚刚',
        scheduleBanner: '🔥 今日群话题：' + grp.hotTopic,
        messages: [
          { id: 'gm_' + Date.now(), sender: 'them', senderName: '群主·热心宠友', msg_type: 'text', content: `欢迎带「${activePet.name}」进群交流呀！`, created_at: '刚刚' }
        ]
      };
      store.conversations.unshift(conv);
      app.persistLocal();
    }
    wx.navigateTo({ url: `/pages/chat/index?convId=${conv.id}` });
  },

  onOpenTeamDetail(e) {
    this.setData({ detailTeamId: e.currentTarget.dataset.teamId }, () => this.refreshView());
  },

  onCloseTeamDetail() {
    this.setData({ detailTeamId: '', detailTeam: null }, () => this.refreshView());
  },

  onOpenPetProfile(e) {
    wx.navigateTo({ url: `/pages/pet-profile/index?petId=${e.currentTarget.dataset.petId}` });
  },

  onApplyJoinTeam() {
    const team = (app.getStore().walk_teams || []).find((t) => t.id === this.data.detailTeamId);
    if (!team) return;
    team.joinState = 'pending';
    app.persistLocal();
    api.request('POST', `/api/walk-teams/${encodeURIComponent(team.id)}/apply`, { petId: app.getActivePet().id });
    this.refreshView();
    wx.showToast({ title: '已提交入队申请，待队长审核', icon: 'none' });
  },

  onApproveJoinDemo() {
    const team = (app.getStore().walk_teams || []).find((t) => t.id === this.data.detailTeamId);
    if (!team) return;
    const myPetId = app.getActivePet().id;
    team.joinState = 'approved';
    if (team.memberPetIds.indexOf(myPetId) === -1) {
      team.memberPetIds.push(myPetId);
    }
    app.persistLocal();
    api.request('POST', `/api/walk-teams/${encodeURIComponent(team.id)}/approve`, { petId: myPetId });
    this.refreshView();
    wx.showToast({ title: '🎉 队长已通过！可进入队伍群聊', icon: 'none' });
  },

  onConsultCaptain() {
    wx.navigateTo({ url: '/pages/chat/index?convId=conv_lucky' });
  },

  onEnterTeamChat() {
    const team = this.data.detailTeam;
    if (!team) return;
    const store = app.getStore();
    const convId = team.conversationId || ('conv_' + team.id);
    let conv = (store.conversations || []).find((c) => c.id === convId);
    if (!conv) {
      conv = {
        id: convId,
        isGroup: true,
        teamId: team.id,
        title: '🚩 ' + team.title,
        avatar: app.getActivePet().avatar,
        unreadCount: 0,
        updatedText: '刚刚',
        scheduleBanner: `📍 ${team.start_time} · ${team.location_name}`,
        messages: [
          { id: 'tm_' + Date.now(), sender: 'them', senderName: '组队小助手', msg_type: 'text', content: '队伍群聊已就绪，出发前记得带好牵引绳与饮水哦🐾', created_at: '刚刚' }
        ]
      };
      store.conversations.unshift(conv);
      app.persistLocal();
    }
    wx.navigateTo({ url: `/pages/chat/index?convId=${conv.id}` });
  },

  /* 发起遛宠组队弹窗 */
  onOpenCreateSheet() {
    this.setData({ showCreateSheet: true });
  },

  onCloseCreateSheet() {
    this.setData({ showCreateSheet: false });
  },

  onCreateTitleInput(e) {
    this.setData({ 'createDraft.title': e.detail.value });
  },

  onCreateTimeInput(e) {
    this.setData({ 'createDraft.startTime': e.detail.value });
  },

  onPickCreatePark(e) {
    this.setData({ 'createDraft.park': e.currentTarget.dataset.park });
  },

  onPickCreateMax(e) {
    this.setData({ 'createDraft.maxMembers': Number(e.currentTarget.dataset.max) });
  },

  onToggleSafetyRule(e) {
    const rule = e.currentTarget.dataset.rule;
    const list = (this.data.createDraft.safetyTags || []).slice();
    const idx = list.indexOf(rule);
    if (idx !== -1) {
      if (list.length > 1) list.splice(idx, 1);
    } else {
      list.push(rule);
    }
    this.setData({ 'createDraft.safetyTags': list });
  },

  async onSubmitCreateTeam() {
    const d = this.data.createDraft;
    const title = (d.title || '').trim() || `周末${d.park}遛狗局`;
    const activePet = app.getActivePet();
    const parkObj = app.globalData.parks.find((p) => p.name === d.park) || app.globalData.parks[0];
    const teamId = 'wt_' + Date.now();
    const convId = 'conv_' + teamId;

    await api.request('POST', '/api/walk-teams', {
      id: teamId,
      captainPetId: activePet.id,
      captainPetName: activePet.name,
      captainAvatar: activePet.avatar,
      title,
      city: app.getStore().preferences.currentCity || '合肥',
      location_name: d.park,
      start_time: d.startTime,
      max_members: d.maxMembers,
      safety_tags: d.safetyTags
    });

    const newTeam = {
      id: teamId,
      creator_id: app.globalData.currentUserId,
      captainPetId: activePet.id,
      title,
      type: 'walk',
      city: '合肥',
      parkName: d.park,
      location_name: d.park,
      lat: parkObj.lat,
      lng: parkObj.lng,
      start_time: d.startTime,
      max_members: d.maxMembers,
      memberPetIds: [activePet.id],
      safety_tags: d.safetyTags,
      routeDistanceKm: '2.8 km 环草坪线',
      joinState: 'approved',
      conversationId: convId,
      note: `队长「${activePet.name}」发起的遛宠局，欢迎遵守牵绳礼仪的毛孩子加入！`
    };

    const store = app.getStore();
    store.walk_teams.unshift(newTeam);
    store.conversations.unshift({
      id: convId,
      isGroup: true,
      teamId,
      title: '🚩 ' + title,
      avatar: activePet.avatar,
      unreadCount: 0,
      updatedText: '刚刚',
      scheduleBanner: `📍 ${d.startTime} · ${d.park}`,
      messages: [
        { id: 'tm_' + Date.now(), sender: 'them', senderName: '组队小助手', msg_type: 'text', content: '队伍群聊已创建成功，快邀宠友入队吧🐾', created_at: '刚刚' }
      ]
    });
    app.persistLocal();

    this.setData({ showCreateSheet: false, detailTeamId: teamId }, () => this.refreshView());
    wx.showToast({ title: '🚩 组队发布成功！', icon: 'none' });
  }
});
