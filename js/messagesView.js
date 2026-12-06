/* ==========================================================================
   爪友圈 (PawCircle) — 模块 5：消息中心与全功能 IM 私聊/群聊
   还原设计稿第 2 屏：顶部四大浅杏橘圆底通知 + 私聊列表 + 文字/图片/位置/约遛卡闭环
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 设计稿第 2 屏四大暖橙面性 SVG 图标 */
  const QUAD_ICONS = {
    likes: `<svg width="22" height="22" viewBox="0 0 24 24" fill="#FF7A3D"><path d="M12 20.6c-.32 0-.64-.11-.9-.33C6.2 16.15 2.5 12.66 2.5 8.5 2.5 5.42 4.92 3 8 3c1.74 0 3.41.81 4 2.09C12.59 3.81 14.26 3 16 3c3.08 0 5.5 2.42 5.5 5.5 0 4.16-3.7 7.65-8.6 11.77-.26.22-.58.33-.9.33Z"/></svg>`,
    follows: `<svg width="22" height="22" viewBox="0 0 24 24" fill="#FF7A3D"><circle cx="9.5" cy="8" r="3.8"/><path d="M3 19c0-3.1 2.9-5 6.5-5s6.5 1.9 6.5 5v.8H3V19Z"/><path d="M19 8v6M16 11h6" stroke="#FF7A3D" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    comments: `<svg width="22" height="22" viewBox="0 0 24 24" fill="#FF7A3D"><path d="M12 3.5c-5 0-9 3.45-9 7.7 0 2.1.98 4 2.58 5.4l-.76 2.8a.7.7 0 0 0 .88.85l3.15-.95c.98.3 2.04.46 3.15.46 5 0 9-3.45 9-7.7s-4-8.56-9-8.56Zm-3.5 7h7a.9.9 0 0 1 0 1.8h-7a.9.9 0 0 1 0-1.8Zm0 3.2h4.5a.9.9 0 0 1 0 1.8H8.5a.9.9 0 0 1 0-1.8Z"/></svg>`,
    walks: `<svg width="22" height="22" viewBox="0 0 24 24" fill="#FF7A3D"><path d="M12 3a6 6 0 0 0-6 6v3.6l-1.5 2.2a1 1 0 0 0 .83 1.56h13.34a1 1 0 0 0 .83-1.56L18 12.6V9a6 6 0 0 0-6-6Zm0 18a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 21Z"/></svg>`
  };

  function getLastPreviewText(conv) {
    const last = (conv.messages || [])[conv.messages.length - 1];
    if (!last) return '打个招呼吧~';
    if (last.msg_type === 'walk_invite') return `[约遛卡片] ${last.walkTime} · ${last.walkLocation}`;
    if (last.msg_type === 'image') return '[萌宠照片]';
    if (last.msg_type === 'location') return `[位置] ${last.locationName}`;
    return last.content;
  }

  /* 展开的顶部聚合通知面板 */
  function renderNotifBucketDrawer(cat) {
    if (!cat) return '';
    const buckets = ZYQStore.notificationBuckets;

    if (cat === 'walks') {
      const walkInvites = ZYQStore.getPendingWalkInvites();
      return `
        <div class="zyq-card notif-expand-panel">
          <div class="notif-expand-panel__head">
            <strong>🔔 约遛邀请通知 (${walkInvites.length})</strong>
            <button type="button" data-action="toggle-notif-cat" data-cat="">收起</button>
          </div>
          ${walkInvites.map((inv) => `
            <div class="notif-walk-item">
              <div class="notif-walk-item__top">
                <img src="${escapeHtml(inv.convAvatar)}" alt="" />
                <div>
                  <strong>${escapeHtml(inv.convTitle)}</strong>
                  <div class="zyq-muted">${escapeHtml(inv.walkTime)} · ${escapeHtml(inv.walkLocation)}</div>
                </div>
              </div>
              <p class="notif-walk-item__note">“${escapeHtml(inv.note)}”</p>
              ${inv.inviteStatus === 'pending' ? `
                <div class="notif-walk-item__btns">
                  <button type="button" class="btn-accept-xs"
                          data-action="respond-im-walk" data-conv-id="${inv.convId}" data-msg-id="${inv.id}" data-reply="accepted">
                    ✓ 接受并生成日程
                  </button>
                  <button type="button" class="btn-decline-xs"
                          data-action="respond-im-walk" data-conv-id="${inv.convId}" data-msg-id="${inv.id}" data-reply="declined">
                    婉拒
                  </button>
                </div>
              ` : `
                <span class="zyq-badge ${inv.inviteStatus === 'accepted' ? 'zyq-badge--safe' : 'zyq-badge--warm'}">
                  ${inv.inviteStatus === 'accepted' ? '✓ 已接受 · 点击进入会话' : '已礼貌婉拒'}
                </span>
              `}
            </div>
          `).join('')}
        </div>
      `;
    }

    const items = buckets[cat] || [];
    const titles = { likes: '❤️ 收到的赞和收藏', follows: '🐾 新增关注宠友', comments: '💬 评论和 @ 互动' };

    return `
      <div class="zyq-card notif-expand-panel">
        <div class="notif-expand-panel__head">
          <strong>${titles[cat]}</strong>
          <button type="button" data-action="toggle-notif-cat" data-cat="">收起</button>
        </div>
        ${items.map((it) => `
          <div class="notif-simple-row">
            <img src="${escapeHtml(it.avatar)}" alt="" />
            <div class="notif-simple-row__text">
              <strong>${escapeHtml(it.petName)}</strong>
              <p>${escapeHtml(it.action || it.content || it.breed)}</p>
            </div>
            <span class="zyq-muted">${escapeHtml(it.time)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* 屏幕 2：消息中心主视图 */
  window.renderMessagesView = function () {
    const state = ZYQStore.state;
    const convs = ZYQStore.getVisibleConversations();
    const walkInvites = ZYQStore.getPendingWalkInvites();
    const pendingWalkCount = walkInvites.filter((w) => w.inviteStatus === 'pending').length;

    const quadItems = [
      { key: 'likes', label: '赞和收藏', badge: ZYQStore.notificationBuckets.likes.filter((x) => x.unread).length },
      { key: 'follows', label: '新增关注', badge: ZYQStore.notificationBuckets.follows.filter((x) => x.unread).length },
      { key: 'comments', label: '评论和@', badge: ZYQStore.notificationBuckets.comments.filter((x) => x.unread).length },
      { key: 'walks', label: '约遛通知', badge: pendingWalkCount }
    ];

    return `
      <div class="screen-view messages-view">
        <!-- 顶部栏：消息   •••|⊙ -->
        <header class="app-topbar">
          <h2 class="zyq-title">消息</h2>
          <div class="topbar-right-cluster">
            <button type="button" class="sort-link is-active" data-action="mark-all-read">一键已读</button>
            ${ZYQIcons.mpCapsule}
          </div>
        </header>

        <div class="screen-scroll">
          <!-- 顶部四大聚合通知（还原设计稿第 2 屏浅杏橘圆底图标） -->
          <section class="zyq-card msg-quad-bar">
            ${quadItems.map((q) => `
              <button type="button"
                      class="msg-quad-btn ${state.activeNotifCategory === q.key ? 'is-active' : ''}"
                      data-action="toggle-notif-cat" data-cat="${q.key}">
                <div class="msg-quad-btn__circle">
                  ${QUAD_ICONS[q.key]}
                  ${q.badge > 0 ? `<sup class="unread-badge">${q.badge}</sup>` : ''}
                </div>
                <span class="msg-quad-btn__label">${q.label}</span>
              </button>
            `).join('')}
          </section>

          ${renderNotifBucketDrawer(state.activeNotifCategory)}

          <!-- 小程序订阅消息与系统 Push 开关条（对齐 PRD 模块 5） -->
          <div class="push-status-bar">
            <span>🔔 微信订阅消息 & APP Push 约遛提醒</span>
            <button type="button" class="push-toggle-pill ${state.wxSubscribeEnabled ? 'is-on' : ''}"
                    data-action="toggle-wx-subscribe">
              ${state.wxSubscribeEnabled ? '✓ 已订阅' : '+ 开启提醒'}
            </button>
          </div>

          <!-- IM 私聊与队伍群聊会话列表 -->
          <section class="zyq-card im-conv-list">
            ${convs.map((conv) => `
              <div class="im-conv-row" data-action="open-chat-room" data-conv-id="${conv.id}">
                <div class="im-conv-row__avatar-wrap">
                  <img src="${escapeHtml(conv.avatar)}" alt="${escapeHtml(conv.title)}" class="im-conv-row__avatar" />
                  ${conv.isGroup ? `<span class="group-mini-tag">群</span>` : ''}
                </div>

                <div class="im-conv-row__main">
                  <div class="im-conv-row__top">
                    <span class="im-conv-row__name">
                      ${escapeHtml(conv.title)}
                      ${!conv.isGroup && conv.gender
                        ? `<i class="${conv.gender === 'male' ? 'is-male' : 'is-female'}">${conv.gender === 'male' ? '♂' : '♀'}</i>`
                        : ''}
                    </span>
                    <span class="zyq-muted">${escapeHtml(conv.updatedText)}</span>
                  </div>

                  <div class="im-conv-row__bottom">
                    <p class="im-conv-row__preview">${escapeHtml(getLastPreviewText(conv))}</p>
                    ${conv.unreadCount > 0 ? `<span class="conv-unread-dot">${conv.unreadCount}</span>` : ''}
                  </div>
                </div>
              </div>
            `).join('')}
          </section>
        </div>
      </div>
    `;
  };

  /* IM 私聊 / 群聊完整交互窗口（支持文字、图片、位置、约遛卡片接受/婉拒 + 举报/拉黑） */
  window.renderChatRoomView = function () {
    const conv = ZYQStore.getConversationById(ZYQStore.state.activeConversationId);
    const activePet = ZYQStore.getActivePet();

    return `
      <div class="screen-view chat-room-view">
        <header class="app-topbar">
          <button type="button" class="nav-back-btn" data-action="back-to-messages">‹</button>
          <div class="chat-room-title" ${conv.targetPetId ? `data-action="open-pet-profile" data-pet-id="${conv.targetPetId}"` : ''}>
            <strong>${escapeHtml(conv.title)}</strong>
            <span class="zyq-muted">${conv.isGroup ? '同城遛宠队伍群聊' : '以「' + escapeHtml(activePet.name) + '」身份对话中'}</span>
          </div>
          ${!conv.isGroup && conv.targetUserId ? `
            <div class="chat-safety-btns">
              <button type="button" class="chat-mini-act" data-action="open-report-modal" data-target-name="${escapeHtml(conv.title)}" data-target-uid="${conv.targetUserId}">举报</button>
              <button type="button" class="chat-mini-act is-danger" data-action="block-user" data-target-uid="${conv.targetUserId}" data-target-name="${escapeHtml(conv.title)}">拉黑</button>
            </div>
          ` : `<span></span>`}
        </header>

        ${conv.scheduleBanner ? `
          <div class="chat-schedule-banner">${escapeHtml(conv.scheduleBanner)}</div>
        ` : ''}

        <!-- 聊天消息流 -->
        <div class="chat-msg-scroll" id="chat-msg-scroller">
          ${(conv.messages || []).map((msg) => {
            const isMe = msg.sender === 'me';
            const avatar = isMe ? activePet.avatar : conv.avatar;

            return `
              <div class="chat-bubble-row ${isMe ? 'is-me' : 'is-them'}">
                <img src="${escapeHtml(avatar)}" alt="" class="chat-bubble-avatar" />
                <div class="chat-bubble-wrap">
                  ${conv.isGroup && !isMe && msg.senderName ? `<div class="chat-sender-label">${escapeHtml(msg.senderName)}</div>` : ''}
                  ${isMe && msg.myPetName ? `<div class="chat-sender-label" style="text-align:right;">出场：${escapeHtml(msg.myPetName)}</div>` : ''}

                  ${msg.msg_type === 'text' ? `
                    <div class="chat-bubble">${escapeHtml(msg.content)}</div>
                  ` : msg.msg_type === 'image' ? `
                    <div class="chat-img-card" data-action="open-lightbox" data-img-url="${escapeHtml(msg.imageUrl)}">
                      <img src="${escapeHtml(msg.imageUrl)}" alt="聊天图片" />
                    </div>
                  ` : msg.msg_type === 'location' ? `
                    <div class="chat-loc-card">
                      <div class="chat-loc-card__head">📍 位置分享</div>
                      <strong>${escapeHtml(msg.locationName)}</strong>
                      <span class="zyq-muted">${escapeHtml(msg.distance || '点击导航前往')}</span>
                    </div>
                  ` : msg.msg_type === 'walk_invite' ? `
                    <div class="chat-walk-card">
                      <div class="chat-walk-card__head">🐾 约个遛弯邀请卡</div>
                      <div class="chat-walk-card__body">
                        <div>🕒 时间：<strong>${escapeHtml(msg.walkTime)}</strong></div>
                        <div>📍 地点：<strong>${escapeHtml(msg.walkLocation)}</strong></div>
                        <p>“${escapeHtml(msg.note)}”</p>
                      </div>
                      ${msg.inviteStatus === 'pending' && !isMe ? `
                        <div class="chat-walk-card__actions">
                          <button type="button" class="btn-accept-xs"
                                  data-action="respond-im-walk" data-conv-id="${conv.id}" data-msg-id="${msg.id}" data-reply="accepted">
                            接受
                          </button>
                          <button type="button" class="btn-decline-xs"
                                  data-action="respond-im-walk" data-conv-id="${conv.id}" data-msg-id="${msg.id}" data-reply="declined">
                            婉拒
                          </button>
                        </div>
                      ` : `
                        <div class="chat-walk-card__status">
                          ${msg.inviteStatus === 'accepted'
                            ? '✓ 已接受 · 已同步至双方遛弯日程'
                            : msg.inviteStatus === 'declined'
                              ? '🌤️ 对方该时段暂不方便'
                              : '⏳ 等待对方确认'}
                        </div>
                      `}
                    </div>
                  ` : ''}

                  <div class="chat-time-stamp">${escapeHtml(msg.created_at || '刚刚')}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- 底部多媒体快捷栏 + 输入框（文字/图片/位置/约遛卡） -->
        <div class="chat-composer-dock">
          <div class="chat-quick-tools">
            <button type="button" class="chat-tool-chip" data-action="send-chat-image" data-conv-id="${conv.id}">🖼️ 发萌照</button>
            <button type="button" class="chat-tool-chip" data-action="send-chat-location" data-conv-id="${conv.id}">📍 发定位</button>
            ${!conv.isGroup && conv.targetPetId ? `
              <button type="button" class="chat-tool-chip is-accent" data-action="open-walk-invite" data-pet-id="${conv.targetPetId}">🐾 约个遛弯卡</button>
            ` : ''}
          </div>

          <form class="chat-input-bar" data-form="send-chat-text" data-conv-id="${conv.id}">
            <input type="text" name="chatText" class="chat-input-bar__field" placeholder="以「${escapeHtml(activePet.name)}」发送消息..." autocomplete="off" />
            <button type="submit" class="chat-input-bar__send">发送</button>
          </form>
        </div>
      </div>
    `;
  };
})();
