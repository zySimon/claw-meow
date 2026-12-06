/* ==========================================================================
   爪友圈 (PawCircle) — 模块 4：活动社群 & 遛宠组队 (Events, Groups & Walk Teams)
   100% 还原设计稿第 1 屏「活动社群」与第 4 屏「遛宠组队路线页」及 PRD UX 流程 3
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSafetyTag(tag) {
    if (tag.includes('疫苗')) {
      return `<span class="zyq-badge zyq-badge--safe">${escapeHtml(tag)}</span>`;
    }
    if (tag.includes('牵绳') || tag.includes('肩高') || tag.includes('推车')) {
      return `<span class="zyq-badge zyq-badge--male">${escapeHtml(tag)}</span>`;
    }
    return `<span class="zyq-badge zyq-badge--warm">${escapeHtml(tag)}</span>`;
  }

  /* Tab 1: 同城活动卡片（还原设计稿第 1 屏） */
  function renderActivityCard(ev) {
    return `
      <article class="zyq-card event-card">
        <div class="event-card__banner" data-action="open-event-detail" data-event-id="${ev.id}">
          <img src="${escapeHtml(ev.cover_url)}" alt="${escapeHtml(ev.title)}" loading="lazy" />
          <span class="event-card__loc-pill">📍 ${escapeHtml(ev.location_name)}</span>
          <span class="event-card__role-pill">${escapeHtml(ev.organizerRole || '同城活动')}</span>
        </div>

        <div class="event-card__body">
          <h3 class="event-card__title" data-action="open-event-detail" data-event-id="${ev.id}">
            ${escapeHtml(ev.title)}
          </h3>

          <div class="event-card__tags">
            ${(ev.event_tags || []).map((t) => `
              <span class="zyq-badge zyq-badge--${t.style || 'warm'}">${escapeHtml(t.label)}</span>
            `).join('')}
            ${(ev.safety_tags || []).slice(0, 2).map(renderSafetyTag).join('')}
          </div>

          <div class="event-card__footer">
            <div class="event-card__meta">
              <div>时间：<strong>${escapeHtml(ev.start_time)}</strong></div>
              <div class="zyq-muted">已报名 ${ev.current_members}/${ev.max_members}人</div>
            </div>

            <button type="button"
                    class="btn-event-signup ${ev.joined ? 'is-joined' : ''}"
                    data-action="toggle-event-signup"
                    data-event-id="${ev.id}">
              ${ev.joined ? '✓ 已报名' : '立即报名'}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  /* Tab 2: 兴趣小组（如“合肥金毛群”） */
  function renderGroupCard(grp) {
    return `
      <article class="zyq-card group-card">
        <div class="group-card__top">
          <img src="${escapeHtml(grp.avatar)}" alt="${escapeHtml(grp.name)}" class="group-card__avatar" />
          <div class="group-card__info">
            <div class="group-card__name-row">
              <h4>${escapeHtml(grp.name)}</h4>
            </div>
            <div class="zyq-muted">${escapeHtml(grp.regionTag)} · ${grp.membersCount}只毛孩 · 今日+${grp.todayPosts}帖</div>
          </div>
          <button type="button"
                  class="btn-group-join ${grp.joined ? 'is-joined' : ''}"
                  data-action="join-or-open-group"
                  data-group-id="${grp.id}">
            ${grp.joined ? '进群聊' : '+ 加入'}
          </button>
        </div>
        <div class="group-card__topic">
          <span>🔥 群内热议：</span>${escapeHtml(grp.hotTopic)}
        </div>
      </article>
    `;
  }

  /* Tab 3: 遛宠组队列表卡 */
  function renderWalkTeamCard(team) {
    const memberPets = (team.memberPetIds || []).map((id) => ZYQStore.getPetById(id)).filter(Boolean);
    const count = memberPets.length;

    return `
      <article class="zyq-card team-list-card" data-action="open-team-detail" data-team-id="${team.id}">
        <div class="team-list-card__head">
          <div>
            <span class="zyq-badge zyq-badge--warm">🚩 ${escapeHtml(team.routeDistanceKm || '环园慢走')}</span>
            <h4 class="team-list-card__title">${escapeHtml(team.title)}</h4>
          </div>
          <span class="team-quota-pill">${count}/${team.max_members}人</span>
        </div>

        <div class="team-list-card__meta zyq-muted">
          <div>📍 集合：${escapeHtml(team.location_name)}</div>
          <div>🕒 时间：${escapeHtml(team.start_time)}</div>
        </div>

        <div class="team-list-card__bottom">
          <div class="avatar-wall-mini">
            ${memberPets.slice(0, 5).map((p) => `
              <img src="${escapeHtml(p.avatar)}" alt="${escapeHtml(p.name)}" title="${escapeHtml(p.name)}" />
            `).join('')}
          </div>

          <div class="team-list-card__tags">
            ${(team.safety_tags || []).slice(0, 2).map(renderSafetyTag).join('')}
            <span class="team-go-link">看路线 ›</span>
          </div>
        </div>
      </article>
    `;
  }

  /* 屏幕 1：活动社群主视图 */
  window.renderEventsView = function () {
    const state = ZYQStore.state;
    const subTab = state.eventsSubTab || 'activities';
    const events = ZYQStore.getEventsList();
    const teams = ZYQStore.getWalkTeamsList();
    const groups = ZYQStore.interestGroups;

    return `
      <div class="screen-view events-view">
        <!-- 顶部栏：还原设计稿「活动社群   🔍 合肥 ⌄」 -->
        <header class="app-topbar">
          <h2 class="zyq-title">活动社群</h2>
          <div class="topbar-right-cluster">
            <button type="button" class="icon-circle-btn" data-action="open-create-team-modal" title="发起组队">+</button>
            <button type="button" class="city-switch-btn" data-action="open-city-picker">
              ${ZYQIcons.search}
              <span>${escapeHtml(state.currentCity)}</span>
              ${ZYQIcons.chevronDown}
            </button>
          </div>
        </header>

        <!-- 三大子模块切换：同城活动 | 兴趣小组 | 遛宠组队 -->
        <div class="subnav-tabs">
          <button type="button" class="subnav-tab ${subTab === 'activities' ? 'is-active' : ''}"
                  data-action="switch-events-subtab" data-subtab="activities">同城活动</button>
          <button type="button" class="subnav-tab ${subTab === 'groups' ? 'is-active' : ''}"
                  data-action="switch-events-subtab" data-subtab="groups">兴趣小组</button>
          <button type="button" class="subnav-tab ${subTab === 'teams' ? 'is-active' : ''}"
                  data-action="switch-events-subtab" data-subtab="teams">遛宠组队</button>
        </div>

        <div class="screen-scroll">
          ${subTab === 'activities' ? `
            <div class="stack-gap-12">
              ${events.map(renderActivityCard).join('')}
            </div>
          ` : subTab === 'groups' ? `
            <div class="group-intro-banner">
              <span>🐾 同城同品种毛孩子家长都在这，入群约遛、拼猫粮、问医院超方便</span>
            </div>
            <div class="stack-gap-10">
              ${groups.map(renderGroupCard).join('')}
            </div>
          ` : `
            <div class="launch-team-banner" data-action="open-create-team-modal">
              <div>
                <strong>🚩 发起一场同城遛宠组队</strong>
                <p>选草坪路线 · 设人数上限 · 勾选牵绳/疫苗安全守则</p>
              </div>
              <span class="launch-team-banner__btn">+ 发起组队</span>
            </div>
            <div class="stack-gap-10">
              ${teams.map(renderWalkTeamCard).join('')}
            </div>
          `}
        </div>
      </div>
    `;
  };

  /* 屏幕 4：遛宠组队路线预览与入队详情页（100% 还原设计稿第 4 屏 + UX 流程 3） */
  window.renderWalkTeamDetailView = function () {
    const team = ZYQStore.getActiveWalkTeam();
    const allWalkTeams = ZYQStore.getWalkTeamsList();
    const memberPets = (team.memberPetIds || []).map((id) => ZYQStore.getPetById(id)).filter(Boolean);
    const activePet = ZYQStore.getActivePet();
    const isFull = memberPets.length >= team.max_members;

    return `
      <div class="screen-view team-detail-view">
        <!-- 顶部小程序导航栏：<   遛宠组队   •••|⊙ -->
        <header class="app-topbar">
          <button type="button" class="nav-back-btn" data-action="back-to-events-teams" title="返回活动社群">
            ‹
          </button>
          <h2 class="zyq-title">遛宠组队</h2>
          ${ZYQIcons.mpCapsule}
        </header>

        <!-- 多队伍快切胶囊条 + 发起新队伍入口 -->
        <div class="team-switcher-strip">
          <div class="team-switcher-pills">
            ${allWalkTeams.map((t) => `
              <button type="button" class="team-mini-pill ${t.id === team.id ? 'is-active' : ''}"
                      data-action="select-walk-team" data-team-id="${t.id}">
                ${escapeHtml(t.parkName || '同城局')}
              </button>
            `).join('')}
          </div>
          <button type="button" class="team-new-link" data-action="open-create-team-modal">+ 我要发起</button>
        </div>

        <div class="team-detail-scroll">
          <!-- 上半屏：公园路线预览地图（还原设计稿第 4 屏：合肥天鹅湖 + 橙色虚线环线 + 4 枚橙色途经大头针） -->
          <div class="team-route-map">
            <svg viewBox="0 0 380 230" preserveAspectRatio="xMidYMid slice" class="team-route-svg" aria-hidden="true">
              <rect width="380" height="230" fill="#F2EDE6"/>
              <!-- 街区白路网 -->
              <rect x="8" y="10" width="90" height="60" rx="8" fill="#E8E2DA"/>
              <rect x="284" y="12" width="88" height="58" rx="8" fill="#E8E2DA"/>
              <rect x="10" y="160" width="82" height="60" rx="8" fill="#E8E2DA"/>
              <rect x="288" y="156" width="84" height="64" rx="8" fill="#E8E2DA"/>
              <path d="M0 78 L380 68 M0 154 L380 164 M104 0 L122 230 M274 0 L258 230 M28 0 L196 230 M352 0 L194 230"
                    stroke="#FFFDF9" stroke-width="8"/>

              <!-- 天鹅湖公园草坪绿洲 -->
              <path d="M108 32 C158 18, 246 24, 274 58 C294 86, 278 164, 234 188 C186 212, 128 198, 102 158 C84 126, 86 48, 108 32 Z"
                    fill="#DCEBD3"/>

              <!-- 天鹅湖中心蓝色水域 -->
              <ellipse cx="194" cy="142" rx="34" ry="25" fill="#B6DFF8"/>

              <!-- 橙色虚线遛狗闭合路线 -->
              <path d="M104 56 C138 36, 172 68, 204 54 C242 38, 286 48, 276 92 C266 132, 248 168, 212 176 C168 184, 114 162, 96 138 C82 118, 86 72, 104 56 Z"
                    fill="rgba(255, 122, 61, 0.05)"
                    stroke="#E86F38"
                    stroke-width="2.6"
                    stroke-dasharray="5 4"/>

              <text x="190" y="106" text-anchor="middle" fill="#3B3532" font-size="12" font-weight="700">
                ${escapeHtml(team.parkName || '合肥天鹅湖')}
              </text>
            </svg>

            <!-- 4 个路线途经大头针 -->
            ${(team.routeWaypoints || []).map((wp) => `
              <div class="route-wp-pin" style="left:${wp.x}%; top:${wp.y}%;" title="${escapeHtml(wp.label)}">
                <span class="route-wp-pin__head"><i></i></span>
                <span class="route-wp-pin__label">${escapeHtml(wp.label)}</span>
              </div>
            `).join('')}

            <span class="route-dist-chip">全程 ${escapeHtml(team.routeDistanceKm || '2.6 km')}</span>
          </div>

          <!-- 下半屏：组队核心信息卡片（还原设计稿第 4 屏布局） -->
          <div class="zyq-card team-info-sheet">
            <h3 class="team-info-sheet__title">${escapeHtml(team.title)}</h3>

            <div class="team-info-rows">
              <div class="team-info-row">
                <span class="team-info-row__icon">📍</span>
                <span>地点：${escapeHtml(team.location_name)}</span>
              </div>
              <div class="team-info-row">
                <span class="team-info-row__icon">🕒</span>
                <span>时间：${escapeHtml(team.start_time)}</span>
              </div>
            </div>

            <div class="team-divider"></div>

            <!-- 已加入毛孩子头像墙 -->
            <div class="team-members-block">
              <div class="team-members-block__head">
                <span>已加入毛孩子 (${memberPets.length}/${team.max_members}人)</span>
                <span class="zyq-muted">点击头像查看疫苗与性格</span>
              </div>

              <div class="team-avatar-wall">
                ${memberPets.map((mp, idx) => `
                  <button type="button" class="team-member-avatar"
                          data-action="open-pet-profile" data-pet-id="${mp.id}"
                          title="${escapeHtml(mp.name)}">
                    <img src="${escapeHtml(mp.avatar)}" alt="${escapeHtml(mp.name)}" />
                    ${idx === 0 ? `<span class="captain-tag">队长</span>` : ''}
                  </button>
                `).join('')}

                ${!isFull ? `
                  <button type="button" class="team-avatar-plus"
                          data-action="apply-join-team" data-team-id="${team.id}"
                          title="以「${escapeHtml(activePet.name)}」申请入队">
                    +
                  </button>
                ` : ''}
              </div>
            </div>

            <!-- 特点安全守则标签 -->
            <div class="team-safety-row">
              <span class="team-safety-row__label">特点安全：</span>
              <div class="team-safety-row__tags">
                ${(team.safety_tags || []).map(renderSafetyTag).join('')}
              </div>
            </div>

            <p class="team-captain-note">📋 队长叮嘱：${escapeHtml(team.note || '文明遛宠，全程牵引，备好饮水与拾便袋~')}</p>

            ${team.joinState === 'pending' ? `
              <div class="team-audit-banner">
                <div>
                  <strong>⏳ 已以「${escapeHtml(activePet.name)}」提交入队申请</strong>
                  <p>队长正在查看你的毛孩子疫苗认证与性格标签...</p>
                </div>
                <button type="button" class="btn-sim-approve" data-action="approve-team-join" data-team-id="${team.id}">
                  ⚡ 模拟队长通过
                </button>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- 底部固定咨询 + 申请加入队伍栏（还原设计稿第 4 屏底部） -->
        <div class="team-bottom-bar">
          <button type="button" class="team-consult-btn" data-action="consult-team-captain" data-team-id="${team.id}">
            ${ZYQIcons.comment}
            <span>咨询</span>
          </button>

          ${team.joinState === 'approved' ? `
            <button type="button" class="team-apply-btn is-joined" data-action="enter-team-chat" data-team-id="${team.id}">
              🎉 已入队 · 进入队伍群聊
            </button>
          ` : team.joinState === 'pending' ? `
            <button type="button" class="team-apply-btn is-pending" data-action="approve-team-join" data-team-id="${team.id}">
              审核中（点此一键通过演示）
            </button>
          ` : `
            <button type="button" class="team-apply-btn" data-action="apply-join-team" data-team-id="${team.id}">
              申请加入队伍（派「${escapeHtml(activePet.name)}」出场）
            </button>
          `}
        </div>
      </div>
    `;
  };
})();
