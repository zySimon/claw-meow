/* ==========================================================================
   爪友圈 (PawCircle) — 全栈主控制器（前端响应式视图 + 后端 REST API / SQLite 同步）
   ========================================================================== */

(function () {
  let toastTimer = null;
  let sloganSaveTimer = null;

  function showToast(message) {
    const el = document.getElementById('zyq-toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('is-visible');
    }, 2600);
  }

  function refreshToolbarStats() {
    /* 异步 API 返回最新表计数后轻量刷新顶部栏与已打开的数据库看板 */
    if (ZYQStore.state.activeModal === 'dbInspector') {
      renderApp(true);
    } else {
      const badgeEl = document.getElementById('sqlite-live-pill');
      if (badgeEl && ZYQStore.state.dbStats) {
        const c = ZYQStore.state.dbStats.counts || {};
        const total = Object.values(c).reduce((a, b) => a + b, 0);
        badgeEl.innerHTML = `🟢 SQLite 已持久化 (${total}行)`;
      }
    }
  }

  function renderStatusBar(isWarmTop) {
    return `
      <div class="phone-statusbar ${isWarmTop ? 'phone-statusbar--warm' : ''}">
        <span class="phone-statusbar__time">9:41</span>
        <div class="phone-statusbar__right">
          <svg width="15" height="11" viewBox="0 0 16 11" fill="currentColor"><rect x="1" y="7" width="2.2" height="3.5" rx="0.7"/><rect x="4.5" y="5" width="2.2" height="5.5" rx="0.7"/><rect x="8" y="2.8" width="2.2" height="7.7" rx="0.7"/><rect x="11.5" y="0.8" width="2.2" height="9.7" rx="0.7"/></svg>
          <svg width="14" height="11" viewBox="0 0 16 12" fill="currentColor"><path d="M8 9.2a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Zm-3.6-1.9a5.2 5.2 0 0 1 7.2 0l1.1-1.2a6.8 6.8 0 0 0-9.4 0l1.1 1.2Zm-2.6-2.7a8.9 8.9 0 0 1 12.4 0l1.1-1.2a10.6 10.6 0 0 0-14.6 0l1.1 1.2Z"/></svg>
          <svg width="21" height="11" viewBox="0 0 24 12" fill="none"><rect x="0.8" y="1" width="19.5" height="10" rx="2.6" stroke="currentColor" stroke-width="1.3"/><rect x="2.5" y="2.7" width="15.5" height="6.6" rx="1.3" fill="currentColor"/><path d="M21.8 4.2v3.6a1.6 1.6 0 0 0 0-3.6Z" fill="currentColor"/></svg>
        </div>
      </div>
    `;
  }

  function renderBottomTabBar(viewKey) {
    if (viewKey === 'teamDetail' || viewKey === 'chatRoom') {
      return '';
    }

    const unread = ZYQStore.getUnreadCount();
    const homeActive = viewKey === 'home' || viewKey === 'events';
    const nearbyActive = viewKey === 'nearby';
    const msgActive = viewKey === 'messages';
    const meActive = viewKey === 'profile';

    return `
      <nav class="phone-tabbar" aria-label="主导航">
        <button type="button" class="tabbar-item ${homeActive ? 'is-active' : ''}"
                data-action="switch-bottom-tab" data-tab="home">
          <span class="tabbar-item__icon">${ZYQIcons.tabHome(homeActive)}</span>
          <span class="tabbar-item__label">首页</span>
        </button>

        <button type="button" class="tabbar-item ${nearbyActive ? 'is-active' : ''}"
                data-action="switch-bottom-tab" data-tab="nearby">
          <span class="tabbar-item__icon">${ZYQIcons.tabNearby(nearbyActive)}</span>
          <span class="tabbar-item__label">附近</span>
        </button>

        <div class="tabbar-center-slot">
          <button type="button" class="tabbar-paw-btn" data-action="open-publish" aria-label="发布动态">
            ${ZYQIcons.pawSolid}
          </button>
        </div>

        <button type="button" class="tabbar-item ${msgActive ? 'is-active' : ''}"
                data-action="switch-bottom-tab" data-tab="messages">
          <span class="tabbar-item__icon">
            ${ZYQIcons.tabMsg(msgActive)}
            ${unread > 0 ? `<sup class="unread-badge">${unread}</sup>` : ''}
          </span>
          <span class="tabbar-item__label">消息</span>
        </button>

        <button type="button" class="tabbar-item ${meActive ? 'is-active' : ''}"
                data-action="switch-bottom-tab" data-tab="profile">
          <span class="tabbar-item__icon">${ZYQIcons.tabMe(meActive)}</span>
          <span class="tabbar-item__label">我的</span>
        </button>
      </nav>
    `;
  }

  function renderPhoneShell(viewKey, captionText, showCorgiMascot) {
    let bodyHtml = '';
    switch (viewKey) {
      case 'home':       bodyHtml = window.renderHomeView(); break;
      case 'nearby':     bodyHtml = window.renderNearbyView(); break;
      case 'events':     bodyHtml = window.renderEventsView(); break;
      case 'teamDetail': bodyHtml = window.renderWalkTeamDetailView(); break;
      case 'messages':   bodyHtml = window.renderMessagesView(); break;
      case 'chatRoom':   bodyHtml = window.renderChatRoomView(); break;
      case 'profile':    bodyHtml = window.renderProfileView(); break;
      default:           bodyHtml = window.renderHomeView();
    }

    const isWarmTop = viewKey === 'profile' && !ZYQStore.state.profileSubPage;

    return `
      <div class="phone-stage-col">
        ${captionText ? `<div class="phone-col-caption">${captionText}</div>` : ''}
        <div class="phone-frame" data-phone-role="${viewKey}">
          ${showCorgiMascot ? `<div class="corgi-mascot" aria-hidden="true">${ZYQIcons.peekingCorgi}</div>` : ''}
          ${renderStatusBar(isWarmTop)}
          <div class="phone-viewport">
            ${bodyHtml}
          </div>
          ${renderBottomTabBar(viewKey)}
        </div>
      </div>
    `;
  }

  function captureScrollMap() {
    const map = {};
    document.querySelectorAll('.phone-frame').forEach((frame, idx) => {
      const role = frame.getAttribute('data-phone-role') || idx;
      const scroller = frame.querySelector('.screen-scroll, .nearby-list-scroll, .team-detail-scroll, .chat-msg-scroll');
      if (scroller) map[role] = scroller.scrollTop;
    });
    return map;
  }

  function restoreScrollMap(map) {
    document.querySelectorAll('.phone-frame').forEach((frame, idx) => {
      const role = frame.getAttribute('data-phone-role') || idx;
      const scroller = frame.querySelector('.screen-scroll, .nearby-list-scroll, .team-detail-scroll, .chat-msg-scroll');
      if (scroller && typeof map[role] === 'number') {
        scroller.scrollTop = map[role];
      }
    });
  }

  window.renderApp = function (preserveScroll = true) {
    const scrollSnapshot = preserveScroll ? captureScrollMap() : {};
    const state = ZYQStore.state;
    const activePet = ZYQStore.getActivePet();

    const toolbarEl = document.getElementById('desktop-toolbar');
    if (toolbarEl) {
      const singleJumpTabs = [
        { key: 'home', label: '1.首页社区' },
        { key: 'nearby', label: '2.附近宠友' },
        { key: 'events', label: '4.活动社群' },
        { key: 'teamDetail', label: '4b.遛宠组队' },
        { key: 'messages', label: '5.消息中心' },
        { key: 'chatRoom', label: '5b.IM私聊' },
        { key: 'profile', label: '7.我的与设置' }
      ];

      const counts = (state.dbStats && state.dbStats.counts) || {};
      const totalRows = Object.values(counts).reduce((a, b) => a + b, 0);
      const dbStatusLabel = state.backendOnline
        ? `🟢 SQLite 已持久化 (${totalRows}行)`
        : `🟡 本地离线预览模式`;

      toolbarEl.innerHTML = `
        <div class="toolbar-top-row">
          <div class="brand-banner">
            <div class="brand-banner__logo">${ZYQIcons.brandLogoPaw}</div>
            <div class="brand-banner__titles">
              <h1>爪友圈</h1>
              <p>和毛孩子，遇见更大的世界</p>
            </div>
          </div>

          <div class="stage-controls">
            <div class="mode-switch-pill">
              <button type="button" class="stage-mode-btn ${state.layoutMode === 'quad' ? 'is-active' : ''}"
                      data-action="set-layout-mode" data-layout="quad">
                🎨 四屏全景（活动+消息+我的+组队）
              </button>
              <button type="button" class="stage-mode-btn ${state.layoutMode === 'dual' ? 'is-active' : ''}"
                      data-action="set-layout-mode" data-layout="dual">
                ✨ 双屏（首页+附近）
              </button>
              <button type="button" class="stage-mode-btn ${state.layoutMode === 'single' ? 'is-active' : ''}"
                      data-action="set-layout-mode" data-layout="single">
                📱 单机全模块
              </button>
            </div>

            <button type="button" class="quick-demo-btn" data-action="open-pet-switcher">
              🐾 出场：<strong>${activePet.name}</strong>
            </button>

            <button type="button" id="sqlite-live-pill" class="sqlite-status-btn ${state.backendOnline ? 'is-online' : ''}"
                    data-action="open-db-inspector" title="查看 SQLite 表统计与重置种子库">
              ${dbStatusLabel}
            </button>
          </div>
        </div>

        ${state.layoutMode === 'single' ? `
          <div class="single-module-jumper">
            <span class="zyq-muted">快捷直达模块：</span>
            ${singleJumpTabs.map((item) => `
              <button type="button" class="jumper-chip ${state.activeTab === item.key ? 'is-active' : ''}"
                      data-action="jump-single-view" data-view="${item.key}">
                ${item.label}
              </button>
            `).join('')}
          </div>
        ` : ''}
      `;
    }

    const rootEl = document.getElementById('app-stage');
    if (state.layoutMode === 'quad') {
      rootEl.className = 'app-stage app-stage--quad';
      rootEl.innerHTML = `
        ${renderPhoneShell('events', '4. 活动社群（同城活动/小组/组队）', false)}
        ${renderPhoneShell('messages', '5. 消息中心（四大通知 + IM私聊）', false)}
        ${renderPhoneShell('profile', '7. 我的与设置（多宠/相亲卡/合规）', false)}
        ${renderPhoneShell('teamDetail', '4b. 遛宠组队（路线地图 + 入队闭环）', true)}
      `;
    } else if (state.layoutMode === 'dual') {
      rootEl.className = 'app-stage app-stage--dual';
      rootEl.innerHTML = `
        ${renderPhoneShell('home', '1. 首页社区（双身份 + 图文/短视频 + 二级回复）', false)}
        ${renderPhoneShell('nearby', '2. 附近宠友（头像大头针 + 模糊偏移 + 约遛）', true)}
      `;
    } else {
      rootEl.className = 'app-stage app-stage--single';
      rootEl.innerHTML = renderPhoneShell(state.activeTab, '', true);
    }

    const modalRoot = document.getElementById('modal-root');
    if (modalRoot) {
      modalRoot.innerHTML = window.renderActiveModal();
    }

    if (preserveScroll) {
      restoreScrollMap(scrollSnapshot);
    }
  };

  function scrollNearbyCardIntoView(petId) {
    requestAnimationFrame(() => {
      const card = document.querySelector(`[data-nearby-card-id="${petId}"]`);
      if (card && card.scrollIntoView) {
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }

  function scrollChatToBottom() {
    requestAnimationFrame(() => {
      const scroller = document.getElementById('chat-msg-scroller');
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    });
  }

  function syncModalDraftInputs() {
    const { activeModal, modalPayload } = ZYQStore.state;
    if (activeModal === 'onboarding' && modalPayload) {
      const nameInput = document.querySelector('input[name="petName"]');
      const breedInput = document.querySelector('input[name="petBreed"]');
      if (nameInput) modalPayload.name = nameInput.value;
      if (breedInput) modalPayload.breed = breedInput.value;
    }
    if (activeModal === 'publish' && modalPayload) {
      const txt = document.querySelector('textarea[name="postContent"]');
      if (txt) modalPayload.content = txt.value;
    }
    if (activeModal === 'walkInvite' && modalPayload) {
      const note = document.querySelector('textarea[name="walkNote"]');
      if (note) modalPayload.note = note.value;
    }
    if (activeModal === 'createTeam' && modalPayload) {
      const titleInput = document.querySelector('input[name="teamTitle"]');
      if (titleInput) modalPayload.title = titleInput.value;
    }
  }

  function handleWalkInviteDecision(convId, msgId, reply) {
    const conv = ZYQStore.getConversationById(convId);
    if (!conv) return;
    const msg = (conv.messages || []).find((m) => m.id === msgId);
    if (msg) msg.inviteStatus = reply;
    const activePetName = ZYQStore.getActivePet().name;

    if (reply === 'accepted') {
      conv.scheduleBanner = `📅 已达成约遛：${msg ? msg.walkTime + ' · ' + msg.walkLocation : '周末草坪见'}`;
      conv.messages.push({
        id: 'im_sys_' + Date.now(),
        sender: 'me',
        myPetName: activePetName,
        msg_type: 'text',
        content: '太棒啦！我已点击「接受」，日程提醒已建好，到时候带牵引绳和小零食草坪见🐾',
        created_at: '刚刚'
      });
      showToast('🎉 已接受约遛并同步写入 SQLite 日程！');
    } else {
      showToast('已温和回执：该时段暂不方便');
    }
    ZYQApi.decideWalkInvite(convId, msgId, reply, activePetName).then(refreshToolbarStats);
  }

  /* 全局点击事件委托 */
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const action = btn.getAttribute('data-action');
    const state = ZYQStore.state;

    if (action !== 'focus-nearby-card') {
      e.stopPropagation();
    }

    switch (action) {
      case 'open-db-inspector': {
        state.activeModal = 'dbInspector';
        renderApp(true);
        break;
      }
      case 'reset-sqlite-demo': {
        await ZYQApi.resetDemoDb();
        state.activeModal = null;
        renderApp(false);
        showToast('🔄 已重置 SQLite 初始种子数据！');
        break;
      }
      case 'set-layout-mode': {
        state.layoutMode = btn.getAttribute('data-layout');
        renderApp(false);
        break;
      }
      case 'jump-single-view': {
        state.layoutMode = 'single';
        state.activeTab = btn.getAttribute('data-view');
        if (state.activeTab === 'profile') state.profileSubPage = null;
        renderApp(false);
        break;
      }
      case 'switch-bottom-tab': {
        const targetTab = btn.getAttribute('data-tab');
        if (targetTab === 'profile') state.profileSubPage = null;
        state.layoutMode = 'single';
        state.activeTab = targetTab;
        renderApp(false);
        break;
      }
      case 'go-events-portal': {
        state.eventsSubTab = btn.getAttribute('data-subtab') || 'activities';
        state.layoutMode = 'single';
        state.activeTab = 'events';
        renderApp(false);
        break;
      }

      /* 模块 4：活动社群、兴趣小组与遛宠组队 */
      case 'switch-events-subtab': {
        state.eventsSubTab = btn.getAttribute('data-subtab');
        renderApp(false);
        break;
      }
      case 'open-event-detail': {
        state.activeModal = 'eventDetail';
        state.modalPayload = { eventId: btn.getAttribute('data-event-id') };
        renderApp(true);
        break;
      }
      case 'toggle-event-signup': {
        const evId = btn.getAttribute('data-event-id');
        const ev = ZYQStore.walk_teams.find((x) => x.id === evId);
        if (ev) {
          ev.joined = !ev.joined;
          ev.current_members += ev.joined ? 1 : -1;
          ev.joinedPetId = ev.joined ? state.activePetId : null;
          if (state.activeModal === 'eventDetail') state.activeModal = null;
          renderApp(true);
          ZYQApi.toggleEventSignup(evId, state.activePetId).then(refreshToolbarStats);
          showToast(ev.joined
            ? `🎉 「${ZYQStore.getActivePet().name}」报名已落库！可在「我的活动」查看`
            : '已取消该活动报名');
        }
        break;
      }
      case 'join-or-open-group': {
        const grp = ZYQStore.interestGroups.find((g) => g.id === btn.getAttribute('data-group-id'));
        if (!grp) break;
        const activePetName = ZYQStore.getActivePet().name;
        if (!grp.joined) {
          grp.joined = true;
          grp.membersCount += 1;
          renderApp(true);
          ZYQApi.joinGroup(grp.id, activePetName).then(refreshToolbarStats);
          showToast(`🐾 已加入「${grp.name}」并同步数据库！再次点击可进群聊`);
        } else {
          await ZYQApi.joinGroup(grp.id, activePetName);
          let conv = ZYQStore.conversations.find((c) => c.id === grp.conversationId);
          if (!conv) {
            conv = {
              id: grp.conversationId,
              isGroup: true,
              title: `🐾 ${grp.name}`,
              avatar: grp.avatar,
              unreadCount: 0,
              updatedText: '刚刚',
              scheduleBanner: `🔥 今日群话题：${grp.hotTopic}`,
              messages: [
                { id: 'gm_' + Date.now(), sender: 'them', senderName: '群主·热心宠友', msg_type: 'text', content: `欢迎新朋友带「${activePetName}」进群交流呀！`, created_at: '刚刚' }
              ]
            };
            ZYQStore.conversations.unshift(conv);
          }
          state.activeConversationId = conv.id;
          state.layoutMode = 'single';
          state.activeTab = 'chatRoom';
          renderApp(false);
        }
        break;
      }
      case 'open-team-detail': {
        state.activeWalkTeamId = btn.getAttribute('data-team-id') || 'wt_swanlake';
        if (state.layoutMode !== 'quad') {
          state.layoutMode = 'single';
          state.activeTab = 'teamDetail';
        }
        renderApp(false);
        break;
      }
      case 'select-walk-team': {
        state.activeWalkTeamId = btn.getAttribute('data-team-id');
        renderApp(false);
        break;
      }
      case 'back-to-events-teams': {
        state.eventsSubTab = 'teams';
        state.layoutMode = 'single';
        state.activeTab = 'events';
        renderApp(false);
        break;
      }
      case 'open-create-team-modal': {
        state.activeModal = 'createTeam';
        state.modalPayload = {
          park: '天鹅湖公园南草坪',
          maxMembers: 8,
          safetyTags: ['需牵绳', '已打疫苗', '禁发情期'],
          title: ''
        };
        renderApp(true);
        break;
      }
      case 'team-pick-park': {
        syncModalDraftInputs();
        state.modalPayload.park = btn.getAttribute('data-park');
        renderApp(true);
        break;
      }
      case 'team-pick-max': {
        syncModalDraftInputs();
        state.modalPayload.maxMembers = Number(btn.getAttribute('data-max'));
        renderApp(true);
        break;
      }
      case 'team-toggle-safety': {
        syncModalDraftInputs();
        const rule = btn.getAttribute('data-rule');
        const list = state.modalPayload.safetyTags || [];
        state.modalPayload.safetyTags = list.includes(rule)
          ? (list.length > 1 ? list.filter((x) => x !== rule) : list)
          : [...list, rule];
        renderApp(true);
        break;
      }
      case 'apply-join-team': {
        const teamId = btn.getAttribute('data-team-id');
        const team = ZYQStore.walk_teams.find((t) => t.id === teamId);
        if (team) {
          team.joinState = 'pending';
          renderApp(true);
          ZYQApi.applyWalkTeam(teamId, state.activePetId).then(refreshToolbarStats);
          showToast(`⏳ 已提交「${ZYQStore.getActivePet().name}」入队申请（已持久化）`);
        }
        break;
      }
      case 'approve-team-join': {
        const teamId = btn.getAttribute('data-team-id');
        const team = ZYQStore.walk_teams.find((t) => t.id === teamId);
        if (team) {
          team.joinState = 'approved';
          if (!team.memberPetIds.includes(state.activePetId)) {
            team.memberPetIds.push(state.activePetId);
          }
          renderApp(true);
          ZYQApi.approveWalkTeam(teamId, state.activePetId).then(refreshToolbarStats);
          showToast('🎉 队长审核通过！入队记录已保存至 SQLite');
        }
        break;
      }
      case 'consult-team-captain': {
        state.activeConversationId = 'conv_lucky';
        state.layoutMode = 'single';
        state.activeTab = 'chatRoom';
        renderApp(false);
        break;
      }
      case 'enter-team-chat': {
        const team = ZYQStore.walk_teams.find((t) => t.id === btn.getAttribute('data-team-id')) || ZYQStore.getActiveWalkTeam();
        let conv = ZYQStore.conversations.find((c) => c.id === team.conversationId);
        if (!conv) {
          conv = {
            id: team.conversationId || ('conv_team_' + team.id),
            isGroup: true,
            title: `🚩 ${team.title}`,
            avatar: ZYQStore.getActivePet().avatar,
            unreadCount: 0,
            updatedText: '刚刚',
            scheduleBanner: `📍 ${team.start_time} · ${team.location_name}`,
            messages: [
              { id: 'tm_' + Date.now(), sender: 'them', senderName: '系统小助手', msg_type: 'text', content: '队伍群聊已就绪，出发前记得清点牵引绳与饮水哦！', created_at: '刚刚' }
            ]
          };
          ZYQStore.conversations.unshift(conv);
        }
        state.activeConversationId = conv.id;
        state.layoutMode = 'single';
        state.activeTab = 'chatRoom';
        renderApp(false);
        break;
      }

      /* 模块 5：消息中心与 IM 私聊操作 */
      case 'toggle-notif-cat': {
        const cat = btn.getAttribute('data-cat');
        state.activeNotifCategory = (!cat || state.activeNotifCategory === cat) ? null : cat;
        if (cat && ZYQStore.notificationBuckets[cat]) {
          ZYQStore.notificationBuckets[cat].forEach((x) => { x.unread = false; });
          ZYQApi.markNotificationsRead(cat).then(refreshToolbarStats);
        }
        renderApp(true);
        break;
      }
      case 'toggle-wx-subscribe': {
        state.wxSubscribeEnabled = !state.wxSubscribeEnabled;
        ZYQApi.savePreferences({ wxSubscribeEnabled: state.wxSubscribeEnabled });
        renderApp(true);
        showToast(state.wxSubscribeEnabled ? '🔔 已开启订阅消息提醒' : '已暂停订阅提醒');
        break;
      }
      case 'open-chat-room': {
        const convId = btn.getAttribute('data-conv-id');
        const conv = ZYQStore.getConversationById(convId);
        if (conv) conv.unreadCount = 0;
        ZYQApi.markConvRead(convId);
        state.activeConversationId = convId;
        state.activeModal = null;
        state.layoutMode = 'single';
        state.activeTab = 'chatRoom';
        renderApp(false);
        scrollChatToBottom();
        break;
      }
      case 'back-to-messages': {
        state.layoutMode = 'single';
        state.activeTab = 'messages';
        renderApp(false);
        break;
      }
      case 'respond-im-walk': {
        handleWalkInviteDecision(
          btn.getAttribute('data-conv-id'),
          btn.getAttribute('data-msg-id'),
          btn.getAttribute('data-reply')
        );
        renderApp(true);
        break;
      }
      case 'send-chat-image': {
        const convId = btn.getAttribute('data-conv-id');
        const conv = ZYQStore.getConversationById(convId);
        const activePet = ZYQStore.getActivePet();
        const msgId = 'im_img_' + Date.now();
        conv.messages.push({
          id: msgId,
          sender: 'me',
          myPetName: activePet.name,
          msg_type: 'image',
          imageUrl: activePet.avatar,
          created_at: '刚刚'
        });
        conv.updatedText = '刚刚';
        ZYQApi.sendChatMessage(convId, {
          id: msgId,
          sender: 'me',
          myPetName: activePet.name,
          msg_type: 'image',
          extra: { imageUrl: activePet.avatar }
        }).then(refreshToolbarStats);
        renderApp(false);
        scrollChatToBottom();
        break;
      }
      case 'send-chat-location': {
        const convId = btn.getAttribute('data-conv-id');
        const conv = ZYQStore.getConversationById(convId);
        const activePet = ZYQStore.getActivePet();
        const locName = `${state.currentCity}·天鹅湖公园南草坪集合点`;
        const msgId = 'im_loc_' + Date.now();
        conv.messages.push({
          id: msgId,
          sender: 'me',
          myPetName: activePet.name,
          msg_type: 'location',
          locationName: locName,
          distance: '已模糊偏移保护 · 适合奔跑',
          created_at: '刚刚'
        });
        conv.updatedText = '刚刚';
        ZYQApi.sendChatMessage(convId, {
          id: msgId,
          sender: 'me',
          myPetName: activePet.name,
          msg_type: 'location',
          content: locName,
          extra: { locationName: locName, distance: '已模糊偏移保护 · 适合奔跑' }
        }).then(refreshToolbarStats);
        renderApp(false);
        scrollChatToBottom();
        showToast('📍 已发送草坪定位卡片并写入消息表');
        break;
      }
      case 'mark-all-read': {
        ZYQStore.conversations.forEach((c) => { c.unreadCount = 0; });
        Object.values(ZYQStore.notificationBuckets).forEach((arr) => arr.forEach((x) => { x.unread = false; }));
        ZYQApi.markNotificationsRead(null).then(refreshToolbarStats);
        renderApp(true);
        showToast('全部消息已标记已读');
        break;
      }

      /* 模块 7：我的、相亲卡导出、拉黑/举报/注销合规操作 */
      case 'open-profile-sub': {
        state.profileSubPage = btn.getAttribute('data-sub') || null;
        renderApp(false);
        break;
      }
      case 'jump-poster-studio': {
        state.datingPosterPetId = btn.getAttribute('data-pet-id') || state.activePetId;
        ZYQApi.savePreferences({ datingPosterPetId: state.datingPosterPetId });
        state.activeModal = null;
        state.profileSubPage = 'datingCard';
        state.layoutMode = 'single';
        state.activeTab = 'profile';
        renderApp(false);
        break;
      }
      case 'pick-poster-pet': {
        state.datingPosterPetId = btn.getAttribute('data-pet-id');
        ZYQApi.savePreferences({ datingPosterPetId: state.datingPosterPetId });
        renderApp(true);
        break;
      }
      case 'pick-poster-theme': {
        state.datingPosterTheme = btn.getAttribute('data-theme');
        ZYQApi.savePreferences({ datingPosterTheme: state.datingPosterTheme });
        renderApp(true);
        break;
      }
      case 'download-poster-png': {
        const petId = btn.getAttribute('data-pet-id');
        window.downloadPetDatingPoster(petId, () => {
          showToast('📥 高清宠物相亲海报 (.png) 已保存至本地！');
        });
        break;
      }
      case 'share-poster-to-feed': {
        const pet = ZYQStore.getPetById(btn.getAttribute('data-pet-id')) || ZYQStore.getActivePet();
        const postId = 'post_poster_' + Date.now();
        const content = `【🪪 宠物交友/相亲名片】大家好，我是${pet.breed}「${pet.name}」（${pet.ageText}）！${state.datingPosterSlogan}`;
        const res = await ZYQApi.createPost({
          id: postId,
          pet_id: pet.id,
          city: state.currentCity,
          content,
          media_urls: [pet.avatar],
          topic_tags: ['萌宠', '同城交友卡', '遛狗'],
          location_name: `${state.currentCity}·天鹅湖公园`
        });
        if (res && res.auditBlocked) {
          showToast('🛡️ ' + res.error);
          break;
        }
        ZYQStore.posts.unshift({
          id: postId,
          user_id: state.currentUserId,
          pet_id: pet.id,
          city: state.currentCity,
          feedScope: ['recommend', 'follow'],
          content,
          media_type: 'images',
          media_urls: [pet.avatar],
          topic_tags: ['萌宠', '同城交友卡', '遛狗'],
          location_name: `${state.currentCity}·天鹅湖公园`,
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
        state.layoutMode = 'single';
        state.activeTab = 'home';
        renderApp(false);
        showToast(`✨ 已将「${pet.name}」相亲卡持久化发布至首页社区！`);
        break;
      }
      case 'log-new-walk': {
        const activePet = ZYQStore.getActivePet();
        const recPayload = {
          id: 'wr_' + Date.now(),
          petName: activePet.name,
          park: `${state.currentCity}·天鹅湖阳光草坪`,
          distanceKm: 2.5,
          durationMin: 36,
          buddies: ['同城偶遇宠友']
        };
        const res = await ZYQApi.addWalkRecord(recPayload);
        ZYQStore.walkRecords.unshift({
          ...recPayload,
          date: (res && res.record && res.record.date) || '刚刚打卡'
        });
        renderApp(true);
        showToast(`🐾 打卡已存入 SQLite！「${activePet.name}」今日 +2.5 km`);
        break;
      }
      case 'open-report-modal': {
        state.activeModal = 'report';
        state.modalPayload = {
          targetName: btn.getAttribute('data-target-name') || '违规内容',
          targetUid: btn.getAttribute('data-target-uid') || 'u_demo',
          reason: '微商营销 / 虚假广告'
        };
        renderApp(true);
        break;
      }
      case 'pick-report-reason': {
        if (state.modalPayload) {
          state.modalPayload.reason = btn.getAttribute('data-reason');
          renderApp(true);
        }
        break;
      }
      case 'block-user': {
        const uid = btn.getAttribute('data-target-uid');
        const name = btn.getAttribute('data-target-name') || '该用户';
        if (uid && !ZYQStore.isBlockedUser(uid)) {
          ZYQStore.blacklist.unshift({
            userId: uid,
            nickname: name,
            reason: '主动拉黑屏蔽',
            blockedAt: '2026-12-06'
          });
          ZYQApi.blockUser(uid, name).then(refreshToolbarStats);
        }
        state.activeModal = null;
        if (state.activeTab === 'chatRoom') state.activeTab = 'messages';
        renderApp(false);
        showToast(`🚫 已拉黑「${name}」并持久化保存（可在设置中移除）`);
        break;
      }
      case 'unblock-user': {
        const uid = btn.getAttribute('data-uid');
        ZYQStore.blacklist = ZYQStore.blacklist.filter((b) => b.userId !== uid);
        ZYQApi.unblockUser(uid).then(refreshToolbarStats);
        renderApp(true);
        showToast('已将该用户移出黑名单');
        break;
      }
      case 'open-delete-account-modal': {
        state.activeModal = 'deleteAccount';
        renderApp(true);
        break;
      }
      case 'restore-demo-account': {
        state.accountDeletedDemo = false;
        state.profileSubPage = null;
        ZYQApi.restoreAccount();
        renderApp(false);
        showToast('✨ 已撤销注销并恢复数据库账号状态');
        break;
      }

      /* 模块 1 & 2 交互 */
      case 'switch-feed-tab': {
        state.homeFeedTab = btn.getAttribute('data-feed-tab');
        renderApp(false);
        break;
      }
      case 'select-topic': {
        state.homeTopicFilter = btn.getAttribute('data-topic');
        renderApp(false);
        break;
      }
      case 'reset-home-filters': {
        state.homeFeedTab = 'recommend';
        state.homeTopicFilter = '全部';
        state.homeSearchQuery = '';
        renderApp(false);
        break;
      }
      case 'toggle-home-search': {
        state.homeSearchOpen = !state.homeSearchOpen;
        renderApp(true);
        break;
      }
      case 'apply-search-kw': {
        state.homeSearchQuery = btn.getAttribute('data-kw') || '';
        renderApp(false);
        break;
      }
      case 'clear-home-search': {
        state.homeSearchQuery = '';
        renderApp(false);
        break;
      }
      case 'toggle-like': {
        const postId = btn.getAttribute('data-post-id');
        const post = ZYQStore.posts.find((p) => p.id === postId);
        if (post) {
          post.liked = !post.liked;
          post.like_count += post.liked ? 1 : -1;
          renderApp(true);
          ZYQApi.toggleLike(postId).then(refreshToolbarStats);
          if (post.liked) showToast(`以「${ZYQStore.getActivePet().name}」的身份送出小红心 ❤️`);
        }
        break;
      }
      case 'toggle-collect': {
        const postId = btn.getAttribute('data-post-id');
        const post = ZYQStore.posts.find((p) => p.id === postId);
        if (post) {
          post.collected = !post.collected;
          post.collect_count += post.collected ? 1 : -1;
          renderApp(true);
          ZYQApi.toggleCollect(postId).then(refreshToolbarStats);
          showToast(post.collected ? '已加入收藏夹 ⭐' : '已取消收藏');
        }
        break;
      }
      case 'share-post': {
        const postId = btn.getAttribute('data-post-id');
        const post = ZYQStore.posts.find((p) => p.id === postId);
        if (post) {
          post.share_count += 1;
          renderApp(true);
          ZYQApi.sharePost(postId).then(refreshToolbarStats);
          showToast('已生成微信宠友分享卡片链接 🔗');
        }
        break;
      }
      case 'toggle-follow': {
        const petId = btn.getAttribute('data-pet-id');
        const pet = ZYQStore.getPetById(petId);
        if (pet) {
          pet.followed = !pet.followed;
          renderApp(true);
          ZYQApi.toggleFollow(petId).then(refreshToolbarStats);
          showToast(pet.followed ? `已关注「${pet.name}」🐾` : `已取消关注「${pet.name}」`);
        }
        break;
      }
      case 'toggle-video': {
        const postId = btn.getAttribute('data-post-id');
        state.playingVideoPostId = state.playingVideoPostId === postId ? null : postId;
        renderApp(true);
        break;
      }
      case 'toggle-comments': {
        const postId = btn.getAttribute('data-post-id');
        state.expandedCommentsPostId = state.expandedCommentsPostId === postId ? null : postId;
        state.replyingTo = null;
        renderApp(true);
        break;
      }
      case 'start-reply': {
        state.replyingTo = {
          postId: btn.getAttribute('data-post-id'),
          commentId: btn.getAttribute('data-comment-id'),
          replyToPetName: btn.getAttribute('data-pet-name')
        };
        renderApp(true);
        break;
      }
      case 'cancel-reply': {
        state.replyingTo = null;
        renderApp(true);
        break;
      }
      case 'jump-nearby-pet': {
        const petId = btn.getAttribute('data-pet-id');
        const target = ZYQStore.getPetById(petId);
        if (target && target.fuzzyDistanceM) {
          state.selectedNearbyPetId = petId;
          state.nearbySpeciesFilter = 'all';
          if (state.layoutMode !== 'dual') {
            state.layoutMode = 'single';
            state.activeTab = 'nearby';
          }
          renderApp(false);
          scrollNearbyCardIntoView(petId);
          showToast(`已在附近地图定位到「${target.name}」（服务端 200m–500m 偏移保护中）`);
        }
        break;
      }
      case 'set-nearby-mode': {
        state.nearbyViewMode = btn.getAttribute('data-mode');
        renderApp(false);
        break;
      }
      case 'set-species-filter': {
        state.nearbySpeciesFilter = btn.getAttribute('data-species');
        renderApp(false);
        break;
      }
      case 'set-nearby-sort': {
        state.nearbySortBy = btn.getAttribute('data-sort');
        renderApp(false);
        break;
      }
      case 'reset-nearby-filters': {
        state.nearbySpeciesFilter = 'all';
        state.nearbyVaccineOnly = false;
        renderApp(false);
        break;
      }
      case 'select-nearby-pet': {
        const petId = btn.getAttribute('data-pet-id');
        state.selectedNearbyPetId = petId;
        renderApp(true);
        scrollNearbyCardIntoView(petId);
        break;
      }
      case 'focus-nearby-card': {
        const petId = btn.getAttribute('data-pet-id');
        if (state.selectedNearbyPetId !== petId) {
          state.selectedNearbyPetId = petId;
          renderApp(true);
        }
        break;
      }
      case 'map-zoom-in': {
        state.mapZoom = Math.min(1.45, +(state.mapZoom + 0.15).toFixed(2));
        renderApp(true);
        break;
      }
      case 'map-zoom-out': {
        state.mapZoom = Math.max(0.85, +(state.mapZoom - 0.15).toFixed(2));
        renderApp(true);
        break;
      }
      case 'map-zoom-reset': {
        state.mapZoom = 1;
        renderApp(true);
        showToast('已回到我的模糊保护中心点 📍');
        break;
      }
      case 'open-pet-switcher': {
        state.activeModal = 'petSwitcher';
        state.modalPayload = null;
        renderApp(true);
        break;
      }
      case 'select-active-pet': {
        const pet = ZYQStore.getPetById(btn.getAttribute('data-pet-id'));
        if (pet) {
          state.activePetId = pet.id;
          state.activeModal = null;
          ZYQApi.savePreferences({ activePetId: pet.id });
          renderApp(true);
          showToast(`已切换为「${pet.name} ${pet.gender === 'male' ? '♂' : '♀'}」出场（已持久化）🐾`);
        }
        break;
      }
      case 'open-pet-profile': {
        state.activeModal = 'petProfile';
        state.modalPayload = { petId: btn.getAttribute('data-pet-id'), profileTab: 'posts', showPoster: false };
        renderApp(true);
        break;
      }
      case 'switch-profile-tab': {
        if (state.modalPayload) {
          state.modalPayload.profileTab = btn.getAttribute('data-subtab');
          renderApp(true);
        }
        break;
      }
      case 'toggle-pet-poster': {
        if (state.modalPayload) {
          state.modalPayload.showPoster = !state.modalPayload.showPoster;
          renderApp(true);
        }
        break;
      }
      case 'open-walk-invite': {
        const target = ZYQStore.getPetById(btn.getAttribute('data-pet-id')) || ZYQStore.getNearbyPets()[0];
        state.activeModal = 'walkInvite';
        state.modalPayload = {
          targetPetId: target.id,
          myPetId: state.activePetId,
          walkTime: '今天 17:30',
          walkPark: target.walkSpot || '天鹅湖公园南草坪',
          note: `嗨 ${target.name}！我是 ${ZYQStore.getActivePet().name}，性格超友好且全程牵绳，一起去草坪跑跑呀~`
        };
        renderApp(true);
        break;
      }
      case 'pick-walk-mypet': {
        syncModalDraftInputs();
        state.modalPayload.myPetId = btn.getAttribute('data-my-pet-id');
        renderApp(true);
        break;
      }
      case 'pick-walk-time': {
        syncModalDraftInputs();
        state.modalPayload.walkTime = btn.getAttribute('data-time');
        renderApp(true);
        break;
      }
      case 'pick-walk-park': {
        syncModalDraftInputs();
        state.modalPayload.walkPark = btn.getAttribute('data-park');
        renderApp(true);
        break;
      }
      case 'sim-walk-response': {
        const reply = btn.getAttribute('data-reply');
        handleWalkInviteDecision(btn.getAttribute('data-conv-id'), btn.getAttribute('data-msg-id'), reply);
        if (state.modalPayload && state.modalPayload.sentInvite) {
          state.modalPayload.sentInvite.simReply = reply;
        }
        renderApp(true);
        break;
      }
      case 'open-onboarding': {
        state.activeModal = 'onboarding';
        state.modalPayload = {
          avatarPreset: 'shiba',
          species: 'dog',
          gender: 'male',
          name: '',
          breed: '柴犬',
          tags: ['社牛本牛', '温顺亲人', '爱玩飞盘']
        };
        renderApp(true);
        break;
      }
      case 'onboard-pick-avatar': {
        syncModalDraftInputs();
        state.modalPayload.avatarPreset = btn.getAttribute('data-avatar-key');
        renderApp(true);
        break;
      }
      case 'onboard-pick-species': {
        syncModalDraftInputs();
        const sp = btn.getAttribute('data-species');
        state.modalPayload.species = sp;
        state.modalPayload.breed = sp === 'cat' ? '英国短毛猫' : '柴犬';
        renderApp(true);
        break;
      }
      case 'onboard-pick-gender': {
        syncModalDraftInputs();
        state.modalPayload.gender = btn.getAttribute('data-gender');
        renderApp(true);
        break;
      }
      case 'onboard-toggle-tag': {
        syncModalDraftInputs();
        const tag = btn.getAttribute('data-tag');
        const cur = state.modalPayload.tags || [];
        if (cur.includes(tag)) state.modalPayload.tags = cur.filter((t) => t !== tag);
        else if (cur.length < 3) state.modalPayload.tags = [...cur, tag];
        else showToast('最多选择 3 个代表性格标签哦~');
        renderApp(true);
        break;
      }
      case 'open-publish': {
        state.activeModal = 'publish';
        state.modalPayload = {
          petId: state.activePetId,
          mediaUrl: './assets/images/lawn_event.jpg',
          topic: '遛狗',
          location: '合肥·天鹅湖公园南草坪',
          content: '',
          auditError: ''
        };
        renderApp(true);
        break;
      }
      case 'pub-pick-pet': {
        syncModalDraftInputs();
        state.modalPayload.petId = btn.getAttribute('data-pet-id');
        renderApp(true);
        break;
      }
      case 'pub-pick-photo': {
        syncModalDraftInputs();
        state.modalPayload.mediaUrl = btn.getAttribute('data-url');
        renderApp(true);
        break;
      }
      case 'pub-pick-topic': {
        syncModalDraftInputs();
        state.modalPayload.topic = btn.getAttribute('data-topic');
        renderApp(true);
        break;
      }
      case 'open-city-picker': {
        state.activeModal = 'cityPicker';
        renderApp(true);
        break;
      }
      case 'select-city': {
        state.currentCity = btn.getAttribute('data-city');
        state.locationGranted = true;
        state.activeModal = null;
        ZYQApi.savePreferences({ currentCity: state.currentCity, locationGranted: true });
        renderApp(false);
        showToast(`已切换至「${state.currentCity}」同城宠友圈 📍`);
        break;
      }
      case 'grant-location-now': {
        state.locationGranted = true;
        ZYQApi.savePreferences({ locationGranted: true });
        renderApp(true);
        break;
      }
      case 'open-lightbox': {
        state.activeModal = 'lightbox';
        state.modalPayload = {
          imgUrl: btn.getAttribute('data-img-url'),
          caption: btn.getAttribute('data-caption') || ''
        };
        renderApp(true);
        break;
      }
      case 'close-modal': {
        state.activeModal = null;
        state.modalPayload = null;
        renderApp(true);
        break;
      }
      case 'close-modal-backdrop': {
        if (e.target === btn) {
          state.activeModal = null;
          state.modalPayload = null;
          renderApp(true);
        }
        break;
      }
    }
  });

  /* 全局表单提交事件委托（直连后端 API 持久化） */
  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();

    const formType = form.getAttribute('data-form');
    const state = ZYQStore.state;
    const activePet = ZYQStore.getActivePet();

    /* 1. 社区评论与二级回复 */
    if (formType === 'submit-comment') {
      const postId = form.getAttribute('data-post-id');
      const text = (form.querySelector('input[name="commentText"]').value || '').trim();
      if (!text) return;
      const post = ZYQStore.posts.find((p) => p.id === postId);
      if (!post) return;

      const commentId = (state.replyingTo ? 'r_' : 'c_') + Date.now();
      const apiRes = await ZYQApi.addComment(postId, {
        id: commentId,
        parent_id: (state.replyingTo && state.replyingTo.postId === postId) ? state.replyingTo.commentId : null,
        pet_id: activePet.id,
        pet_name: activePet.name,
        pet_gender: activePet.gender,
        pet_avatar: activePet.avatar,
        reply_to_name: (state.replyingTo && state.replyingTo.postId === postId) ? state.replyingTo.replyToPetName : '',
        content: text
      });

      if (apiRes && !apiRes.ok && !apiRes.offline && apiRes.error) {
        showToast('🛡️ ' + apiRes.error);
        return;
      }

      if (state.replyingTo && state.replyingTo.postId === postId) {
        const parentComment = post.comments.find((c) => c.id === state.replyingTo.commentId);
        if (parentComment) {
          parentComment.replies = parentComment.replies || [];
          parentComment.replies.push({
            id: commentId,
            pet_id: activePet.id,
            pet_name: activePet.name,
            pet_gender: activePet.gender,
            reply_to: state.replyingTo.replyToPetName,
            content: text,
            time: '刚刚'
          });
        }
        state.replyingTo = null;
      } else {
        post.comments.push({
          id: commentId,
          pet_id: activePet.id,
          pet_name: activePet.name,
          pet_gender: activePet.gender,
          pet_avatar: activePet.avatar,
          content: text,
          time: '刚刚',
          replies: []
        });
      }
      renderApp(true);
      showToast(`「${activePet.name}」的评论已存入 SQLite 🐾`);
    }

    /* 2. 发送约个遛弯卡片 */
    if (formType === 'send-walk-invite') {
      const targetPet = ZYQStore.getPetById(form.getAttribute('data-target-pet-id'));
      const myPet = ZYQStore.getPetById(state.modalPayload.myPetId) || activePet;
      const note = (form.querySelector('textarea[name="walkNote"]').value || '').trim() || '一起去草坪遛弯放电呀~';
      const newMsgId = 'im_walk_' + Date.now();

      let conv = ZYQStore.conversations.find((c) => !c.isGroup && c.targetPetId === targetPet.id);
      if (!conv) {
        conv = {
          id: 'conv_' + targetPet.id,
          isGroup: false,
          targetPetId: targetPet.id,
          targetUserId: targetPet.user_id,
          title: targetPet.name,
          gender: targetPet.gender,
          avatar: targetPet.avatar,
          unreadCount: 1,
          updatedText: '刚刚',
          scheduleBanner: '',
          messages: []
        };
        ZYQStore.conversations.unshift(conv);
      }

      conv.messages.push({
        id: newMsgId,
        sender: 'me',
        myPetName: myPet.name,
        msg_type: 'walk_invite',
        walkTime: state.modalPayload.walkTime,
        walkLocation: state.modalPayload.walkPark,
        note,
        inviteStatus: 'pending',
        created_at: '刚刚'
      });
      conv.updatedText = '刚刚';
      conv.unreadCount = (conv.unreadCount || 0) + 1;

      await ZYQApi.sendWalkInvite({
        msg_id: newMsgId,
        target_pet_id: targetPet.id,
        my_pet_id: myPet.id,
        walk_time: state.modalPayload.walkTime,
        walk_location: state.modalPayload.walkPark,
        note
      });

      state.modalPayload.sentInvite = {
        convId: conv.id,
        msgId: newMsgId,
        myPetName: myPet.name,
        myPetAvatar: myPet.avatar,
        walkTime: state.modalPayload.walkTime,
        walkLocation: state.modalPayload.walkPark,
        note,
        simReply: null
      };

      renderApp(true);
      showToast(`约遛卡片已写入 SQLite messages 表！`);
    }

    /* 3. IM 聊天发送文字 + 智能宠友自动回复（双双落库） */
    if (formType === 'send-chat-text') {
      const convId = form.getAttribute('data-conv-id');
      const conv = ZYQStore.getConversationById(convId);
      const input = form.querySelector('input[name="chatText"]');
      const text = (input.value || '').trim();
      if (!text || !conv) return;

      const myMsgId = 'im_txt_' + Date.now();
      conv.messages.push({
        id: myMsgId,
        sender: 'me',
        myPetName: activePet.name,
        msg_type: 'text',
        content: text,
        created_at: '刚刚'
      });
      conv.updatedText = '刚刚';
      ZYQApi.sendChatMessage(convId, {
        id: myMsgId,
        sender: 'me',
        myPetName: activePet.name,
        msg_type: 'text',
        content: text
      }).then(refreshToolbarStats);

      renderApp(false);
      scrollChatToBottom();

      setTimeout(() => {
        const replyId = 'im_reply_' + Date.now();
        const replySender = conv.isGroup ? '群友·柯基Lucky' : conv.title;
        const replyContent = `收到啦！我家毛孩子听到要跟「${activePet.name}」一起玩已经开始摇尾巴啦🐾`;
        conv.messages.push({
          id: replyId,
          sender: 'them',
          senderName: replySender,
          msg_type: 'text',
          content: replyContent,
          created_at: '刚刚'
        });
        ZYQApi.sendChatMessage(convId, {
          id: replyId,
          sender: 'them',
          senderName: replySender,
          msg_type: 'text',
          content: replyContent
        }).then(refreshToolbarStats);
        renderApp(false);
        scrollChatToBottom();
      }, 650);
    }

    /* 4. 发起新遛宠组队 */
    if (formType === 'create-walk-team') {
      const title = (form.querySelector('input[name="teamTitle"]').value || '').trim();
      const startTime = (form.querySelector('input[name="teamTime"]').value || '').trim();
      const payload = state.modalPayload || {};
      const newTeamId = 'wt_' + Date.now();
      const newConvId = 'conv_' + newTeamId;

      await ZYQApi.createWalkTeam({
        id: newTeamId,
        captainPetId: activePet.id,
        captainPetName: activePet.name,
        captainAvatar: activePet.avatar,
        title,
        city: state.currentCity,
        location_name: payload.park,
        start_time: startTime,
        max_members: payload.maxMembers || 8,
        safety_tags: payload.safetyTags || ['需牵绳', '已打疫苗']
      });

      const newTeam = {
        id: newTeamId,
        creator_id: state.currentUserId,
        captainPetId: activePet.id,
        title,
        type: 'walk',
        city: state.currentCity,
        parkName: payload.park.split('公园')[0] + '公园',
        location_name: payload.park,
        start_time: startTime,
        max_members: payload.maxMembers || 8,
        memberPetIds: [activePet.id],
        safety_tags: payload.safetyTags || ['需牵绳', '已打疫苗'],
        routeDistanceKm: '2.8 km 阳光环草坪线',
        routeWaypoints: [
          { x: 24, y: 28, label: '草坪集合点' },
          { x: 74, y: 25, label: '树荫慢走道' },
          { x: 68, y: 72, label: '饮水休整点' },
          { x: 26, y: 66, label: '自由嗅闻区' }
        ],
        joinState: 'approved',
        conversationId: newConvId,
        note: `队长「${activePet.name}」发起的同城遛宠局，欢迎遵守牵绳礼仪的毛孩子加入！`,
        status: 'open'
      };

      ZYQStore.walk_teams.unshift(newTeam);
      ZYQStore.conversations.unshift({
        id: newConvId,
        isGroup: true,
        teamId: newTeamId,
        title: `🚩 ${title}`,
        avatar: activePet.avatar,
        unreadCount: 0,
        updatedText: '刚刚',
        scheduleBanner: `📍 ${startTime} · ${payload.park}`,
        messages: [
          { id: 'tm_' + Date.now(), sender: 'them', senderName: '组队小助手', msg_type: 'text', content: '队伍群聊已在数据库创建就绪，出发前记得带好牵引绳与饮水哦🐾', created_at: '刚刚' }
        ]
      });

      state.activeWalkTeamId = newTeamId;
      state.activeModal = null;
      state.modalPayload = null;
      if (state.layoutMode !== 'quad') {
        state.layoutMode = 'single';
        state.activeTab = 'teamDetail';
      }
      renderApp(false);
      showToast('🚩 遛宠组队已写入 SQLite walk_teams 表！');
    }

    /* 5. 30秒建档生成新毛孩子 */
    if (formType === 'create-pet-card') {
      const name = (form.querySelector('input[name="petName"]').value || '').trim() || '小豆包';
      const breed = (form.querySelector('input[name="petBreed"]').value || '').trim() || '柴犬';
      const avatarUrl = form.querySelector('input[name="avatarUrl"]').value;
      const payload = state.modalPayload || {};
      const newPetId = 'pet_' + Date.now();
      const tags = (payload.tags && payload.tags.length) ? payload.tags : ['元气满满', '温顺亲人'];

      await ZYQApi.createPet({
        id: newPetId,
        name,
        species: payload.species || 'dog',
        breed,
        gender: payload.gender || 'male',
        tags,
        avatar: avatarUrl
      });

      const newPet = {
        id: newPetId,
        user_id: state.currentUserId,
        name,
        species: payload.species || 'dog',
        breed,
        gender: payload.gender || 'male',
        ageText: '1岁',
        birthday: '2025-12-01',
        tags,
        vaccine_verified: true,
        neutered: true,
        leash_habit: true,
        avatar: avatarUrl,
        is_default: false,
        bio: `大家好呀，我是刚加入爪友圈的${breed}「${name}」，多多关照！`,
        album: [avatarUrl]
      };

      ZYQStore.pets.unshift(newPet);
      state.activePetId = newPetId;
      state.activeModal = null;
      state.modalPayload = null;
      renderApp(true);
      showToast(`🎉 建档成功！「${newPet.name}」已写入 SQLite pets 表`);
    }

    /* 6. 发布新动态（优先调用服务端内容安全审核 API，离线时本地兜底拦截） */
    if (formType === 'publish-post') {
      const content = (form.querySelector('textarea[name="postContent"]').value || '').trim();
      const loc = form.querySelector('select[name="postLocation"]').value;
      const payload = state.modalPayload || {};
      const chosenPet = ZYQStore.getPetById(payload.petId) || activePet;
      const newPostId = 'post_' + Date.now();

      if (state.backendOnline) {
        const res = await ZYQApi.createPost({
          id: newPostId,
          pet_id: chosenPet.id,
          city: state.currentCity,
          content,
          media_urls: [payload.mediaUrl || './assets/images/lawn_event.jpg'],
          topic_tags: [payload.topic || '日常', '同城新鲜事'],
          location_name: loc
        });
        if (res && res.auditBlocked) {
          payload.content = content;
          payload.auditError = res.error;
          renderApp(true);
          return;
        }
      } else {
        const bannedWords = ['代购微商', '赌博', '违禁', '虐待', '假药'];
        const hitWord = bannedWords.find((w) => content.includes(w));
        if (hitWord) {
          payload.content = content;
          payload.auditError = `检测到敏感或违规营销词「${hitWord}」，已拦截发布。`;
          renderApp(true);
          return;
        }
      }

      ZYQStore.posts.unshift({
        id: newPostId,
        user_id: state.currentUserId,
        pet_id: chosenPet.id,
        city: state.currentCity,
        feedScope: ['recommend', 'follow'],
        content,
        media_type: 'images',
        media_urls: [payload.mediaUrl || './assets/images/lawn_event.jpg'],
        topic_tags: [payload.topic || '日常', '同城新鲜事'],
        location_name: loc,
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

      state.activePetId = chosenPet.id;
      state.activeModal = null;
      state.modalPayload = null;
      state.layoutMode = 'single';
      state.activeTab = 'home';
      renderApp(false);
      showToast(`✨ 服务端审核通过！「${chosenPet.name}」的动态已存入 SQLite`);
    }

    /* 7. 提交实名举报 */
    if (formType === 'submit-report') {
      const payload = state.modalPayload || {};
      const note = (form.querySelector('textarea[name="reportNote"]').value || '').trim();
      const res = await ZYQApi.submitReport({
        targetUid: payload.targetUid || '',
        targetName: payload.targetName || '违规对象',
        reason: payload.reason || '违规内容',
        note
      });
      ZYQStore.reports.unshift({
        id: (res && res.report && res.report.id) || ('rp_' + Date.now()),
        targetName: payload.targetName || '违规对象',
        reason: payload.reason || '违规内容',
        time: (res && res.report && res.report.time) || '刚刚提交'
      });
      state.activeModal = null;
      state.modalPayload = null;
      renderApp(true);
      showToast('🛡️ 举报工单已写入 SQLite safety_reports 表！');
    }

    /* 8. 注销账号合规确认 */
    if (formType === 'confirm-delete-account') {
      const word = (form.querySelector('input[name="confirmWord"]').value || '').trim();
      if (word !== '确认注销') {
        showToast('请准确输入「确认注销」四个字以确认操作');
        return;
      }
      state.accountDeletedDemo = true;
      state.activeModal = null;
      state.profileSubPage = 'settings';
      ZYQApi.deleteAccount();
      if (state.layoutMode === 'dual') {
        state.layoutMode = 'single';
        state.activeTab = 'profile';
      }
      renderApp(false);
      showToast('已提交账号注销申请并写入数据库（7 天冷静期）');
    }
  });

  document.addEventListener('input', (e) => {
    const searchInp = e.target.closest('[data-input="home-search"]');
    if (searchInp) {
      const pos = searchInp.selectionStart;
      ZYQStore.state.homeSearchQuery = searchInp.value;
      renderApp(false);
      const nextInp = document.querySelector('[data-input="home-search"]');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(pos, pos);
      }
    }

    const sloganInp = e.target.closest('[data-input="poster-slogan"]');
    if (sloganInp) {
      const pos = sloganInp.selectionStart;
      ZYQStore.state.datingPosterSlogan = sloganInp.value;
      renderApp(true);
      const nextInp = document.querySelector('[data-input="poster-slogan"]');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(pos, pos);
      }
      clearTimeout(sloganSaveTimer);
      sloganSaveTimer = setTimeout(() => {
        ZYQApi.savePreferences({ datingPosterSlogan: ZYQStore.state.datingPosterSlogan });
      }, 450);
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.closest('[data-change="toggle-vaccine-only"]')) {
      ZYQStore.state.nearbyVaccineOnly = e.target.checked;
      renderApp(false);
    }
    if (e.target.closest('[data-change="toggle-location-perm"]')) {
      ZYQStore.state.locationGranted = e.target.checked;
      ZYQApi.savePreferences({ locationGranted: e.target.checked });
      renderApp(true);
    }
    if (e.target.closest('[data-change="toggle-stranger-walk"]')) {
      ZYQStore.state.privacyStrangerWalk = e.target.checked;
      ZYQApi.savePreferences({ privacyStrangerWalk: e.target.checked });
      showToast(e.target.checked ? '已允许附近宠友向你发起约遛' : '已隐藏你的快捷被约遛入口');
    }
    if (e.target.closest('[data-change="toggle-show-vaccine"]')) {
      ZYQStore.state.privacyShowVaccine = e.target.checked;
      ZYQApi.savePreferences({ privacyShowVaccine: e.target.checked });
      showToast(e.target.checked ? '已公开展示疫苗本认证角标' : '已隐藏疫苗角标展示');
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth < 880 && ZYQStore.state.layoutMode !== 'single') {
      ZYQStore.state.layoutMode = 'single';
      renderApp(true);
    }
  });

  document.addEventListener('DOMContentLoaded', async () => {
    renderApp(false);
    const connected = await ZYQApi.bootstrap();
    if (connected) {
      renderApp(false);
    }
  });
})();
