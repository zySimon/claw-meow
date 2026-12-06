/* ==========================================================================
   爪友圈 (PawCircle) — 模块 3 深化 & 模块 7：我的与设置
   100% 还原设计稿第 3 屏，并完整实现：多宠切换、我的活动、遛宠记录、
   宠物相亲卡（含 Canvas 高清 PNG 导出）、隐私黑名单、举报与注销账号合规链路
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 子页面 1：我的活动与组队 */
  function renderMyActivitiesSubPage() {
    const joinedEvents = ZYQStore.walk_teams.filter((x) => x.type === 'event' && x.joined);
    const joinedTeams = ZYQStore.walk_teams.filter((x) => x.type === 'walk' && (x.joinState === 'approved' || x.memberPetIds.includes(ZYQStore.state.activePetId)));

    return `
      <div class="screen-view">
        <header class="app-topbar">
          <button type="button" class="nav-back-btn" data-action="open-profile-sub" data-sub="">‹</button>
          <h2 class="zyq-title">我的活动与组队</h2>
          <span></span>
        </header>
        <div class="screen-scroll">
          <div class="section-subtitle">已报名同城活动 (${joinedEvents.length})</div>
          ${joinedEvents.length ? joinedEvents.map((ev) => `
            <div class="zyq-card sub-item-card">
              <img src="${escapeHtml(ev.cover_url)}" alt="" class="sub-item-card__thumb" />
              <div class="sub-item-card__info">
                <strong>${escapeHtml(ev.title)}</strong>
                <div class="zyq-muted">${escapeHtml(ev.start_time)} · ${escapeHtml(ev.location_name)}</div>
                <span class="zyq-badge zyq-badge--safe">✓ 电子入场券已生效</span>
              </div>
              <button type="button" class="btn-outline-xs" data-action="toggle-event-signup" data-event-id="${ev.id}">取消</button>
            </div>
          `).join('') : `<div class="zyq-card empty-mini">暂未报名活动，去「活动社群」逛逛吧~</div>`}

          <div class="section-subtitle" style="margin-top:14px;">我的遛宠组队 (${joinedTeams.length})</div>
          ${joinedTeams.map((tm) => `
            <div class="zyq-card sub-item-card">
              <div class="sub-item-card__info">
                <strong>🚩 ${escapeHtml(tm.title)}</strong>
                <div class="zyq-muted">${escapeHtml(tm.start_time)} · ${escapeHtml(tm.location_name)}</div>
              </div>
              <button type="button" class="btn-walk-sm" data-action="enter-team-chat" data-team-id="${tm.id}">群聊</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  /* 子页面 2：遛宠记录 */
  function renderWalkRecordsSubPage() {
    const records = ZYQStore.walkRecords;
    const totalKm = records.reduce((s, r) => s + r.distanceKm, 0).toFixed(1);
    const totalMin = records.reduce((s, r) => s + r.durationMin, 0);
    const activePet = ZYQStore.getActivePet();

    return `
      <div class="screen-view">
        <header class="app-topbar">
          <button type="button" class="nav-back-btn" data-action="open-profile-sub" data-sub="">‹</button>
          <h2 class="zyq-title">遛宠记录</h2>
          <button type="button" class="sort-link is-active" data-action="log-new-walk">+ 打卡今日</button>
        </header>
        <div class="screen-scroll">
          <div class="zyq-card walk-summary-banner">
            <div><span class="zyq-muted">本周遛宠次数</span><strong>${records.length} 次</strong></div>
            <div><span class="zyq-muted">累计里程</span><strong>${totalKm} km</strong></div>
            <div><span class="zyq-muted">陪伴时长</span><strong>${totalMin} 分钟</strong></div>
          </div>

          <button type="button" class="btn-brand-block" style="margin: 12px 0;" data-action="log-new-walk">
            🐾 记录「${escapeHtml(activePet.name)}」刚刚完成的遛弯足迹
          </button>

          <div class="stack-gap-10">
            ${records.map((r) => `
              <div class="zyq-card walk-record-row">
                <div class="walk-record-row__top">
                  <strong>🐕 ${escapeHtml(r.petName)} · ${escapeHtml(r.park)}</strong>
                  <span class="zyq-badge zyq-badge--warm">${r.distanceKm} km</span>
                </div>
                <div class="zyq-muted" style="margin-top:4px;">
                  ${escapeHtml(r.date)} · 用时 ${r.durationMin} 分钟
                  ${r.buddies && r.buddies.length ? ` · 同行宠友：${escapeHtml(r.buddies.join('、'))}` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  /* 子页面 3：宠物相亲卡 / 交友海报生成器（支持 Canvas 真机导出 PNG 与发帖） */
  function renderDatingCardSubPage() {
    const state = ZYQStore.state;
    const myPets = ZYQStore.getMyPets();
    const pet = ZYQStore.getPetById(state.datingPosterPetId) || myPets[0];
    const theme = state.datingPosterTheme || 'warm';

    const themes = [
      { key: 'warm', label: '暖阳杏橘' },
      { key: 'meadow', label: '森系草坪' },
      { key: 'blossom', label: '樱花甜粉' }
    ];

    return `
      <div class="screen-view">
        <header class="app-topbar">
          <button type="button" class="nav-back-btn" data-action="open-profile-sub" data-sub="">‹</button>
          <h2 class="zyq-title">宠物相亲 / 交友卡</h2>
          <span></span>
        </header>

        <div class="screen-scroll">
          <!-- 选择生成哪只毛孩子 -->
          <div class="mini-pet-selector" style="margin-bottom:10px;">
            ${myPets.map((mp) => `
              <button type="button" class="mini-pet-chip ${mp.id === pet.id ? 'is-selected' : ''}"
                      data-action="pick-poster-pet" data-pet-id="${mp.id}">
                <img src="${escapeHtml(mp.avatar)}" alt="" />
                <span>${escapeHtml(mp.name)}</span>
              </button>
            `).join('')}
          </div>

          <!-- 海报实时预览画布卡 -->
          <div class="poster-studio-card poster-theme--${theme}">
            <div class="poster-studio-card__header">
              <span>🐾 爪友圈 · 同城毛孩子交友名片</span>
              <span>📍 ${escapeHtml(state.currentCity)}</span>
            </div>

            <div class="poster-studio-card__hero">
              <img src="${escapeHtml(pet.avatar)}" alt="${escapeHtml(pet.name)}" class="poster-studio-card__photo" />
              <div class="poster-studio-card__badges">
                ${pet.vaccine_verified ? `<span class="zyq-badge zyq-badge--safe">🛡️ 疫苗已认证</span>` : ''}
                <span class="zyq-badge ${pet.gender === 'male' ? 'zyq-badge--male' : 'zyq-badge--female'}">
                  ${pet.gender === 'male' ? '♂ 阳光弟弟' : '♀ 甜美妹妹'}
                </span>
              </div>
            </div>

            <div class="poster-studio-card__body">
              <h3>你好呀，我是「${escapeHtml(pet.name)}」</h3>
              <div class="poster-sub">${escapeHtml(pet.breed)} · ${escapeHtml(pet.ageText)} · ${pet.neutered ? '已绝育' : '未绝育'}</div>
              <div class="poster-tags">
                ${(pet.tags || []).map((t) => `<span># ${escapeHtml(t)}</span>`).join('')}
              </div>
              <p class="poster-quote">“${escapeHtml(state.datingPosterSlogan)}”</p>

              <div class="poster-qr-footer">
                <div>
                  <strong>微信搜「爪友圈」找我约遛弯</strong>
                  <span>同城宠物第一社交身份社区</span>
                </div>
                <div class="pseudo-qr">🐾</div>
              </div>
            </div>
          </div>

          <!-- 主题配色与交友宣言编辑 -->
          <div class="form-block" style="margin-top:12px;">
            <label class="form-label">海报配色风格</label>
            <div class="chip-grid-3">
              ${themes.map((th) => `
                <button type="button" class="option-chip ${theme === th.key ? 'is-selected' : ''}"
                        data-action="pick-poster-theme" data-theme="${th.key}">${th.label}</button>
              `).join('')}
            </div>
          </div>

          <div class="form-block">
            <label class="form-label">自定义交友 / 相亲宣言</label>
            <textarea rows="2" class="warm-textarea" data-input="poster-slogan">${escapeHtml(state.datingPosterSlogan)}</textarea>
          </div>

          <div class="poster-action-pair">
            <button type="button" class="btn-secondary-warm" data-action="share-poster-to-feed" data-pet-id="${pet.id}">
              📤 发到社区招亲
            </button>
            <button type="button" class="btn-brand-flex" data-action="download-poster-png" data-pet-id="${pet.id}">
              📥 保存高清海报 (.png)
            </button>
          </div>
        </div>
      </div>
    `;
  }

  /* 子页面 4：设置与隐私合规中心（黑名单管理 + 举报记录 + 注销账号完整链路） */
  function renderSettingsSubPage() {
    const state = ZYQStore.state;

    if (state.accountDeletedDemo) {
      return `
        <div class="screen-view">
          <header class="app-topbar">
            <h2 class="zyq-title">账号注销回执</h2>
          </header>
          <div class="screen-scroll">
            <div class="zyq-card empty-state-card" style="margin-top:24px;">
              <div class="empty-state-card__emoji">🛡️</div>
              <h3 class="zyq-title">账号注销申请已受理</h3>
              <p class="zyq-body" style="margin-top:8px;">
                系统已进入 7 天冷静期锁定状态，期满后将永久清除该账号下的用户资料、宠物档案、动态与聊天记录。
              </p>
              <button type="button" class="btn-brand-block" style="margin-top:16px;" data-action="restore-demo-account">
                撤销注销并恢复演示账号
              </button>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="screen-view">
        <header class="app-topbar">
          <button type="button" class="nav-back-btn" data-action="open-profile-sub" data-sub="">‹</button>
          <h2 class="zyq-title">隐私、黑名单与账号设置</h2>
          <span></span>
        </header>

        <div class="screen-scroll">
          <!-- 1. 隐私保护设置 -->
          <div class="section-subtitle">隐私保护</div>
          <div class="zyq-card settings-group">
            <div class="settings-row">
              <div>
                <strong>附近地图模糊偏移保护</strong>
                <div class="zyq-muted">系统强制随机偏移 200m–500m，隐藏真实门牌</div>
              </div>
              <span class="zyq-badge zyq-badge--safe">强制保护中</span>
            </div>

            <label class="settings-row">
              <div>
                <strong>允许同城宠友向我发起「约个遛弯」</strong>
                <div class="zyq-muted">关闭后附近列表将隐藏你的快捷约遛按钮</div>
              </div>
              <input type="checkbox" data-change="toggle-stranger-walk" ${state.privacyStrangerWalk ? 'checked' : ''} />
            </label>

            <label class="settings-row">
              <div>
                <strong>公开展示毛孩子疫苗认证角标</strong>
                <div class="zyq-muted">开启可显著提升线下约遛信任度</div>
              </div>
              <input type="checkbox" data-change="toggle-show-vaccine" ${state.privacyShowVaccine ? 'checked' : ''} />
            </label>
          </div>

          <!-- 2. 黑名单管理（PRD 模块 7 硬性要求） -->
          <div class="section-subtitle" style="margin-top:14px;">黑名单管理 (${ZYQStore.blacklist.length})</div>
          <div class="zyq-card settings-group">
            ${ZYQStore.blacklist.length ? ZYQStore.blacklist.map((b) => `
              <div class="settings-row">
                <div>
                  <strong>${escapeHtml(b.nickname)}</strong>
                  <div class="zyq-muted">拉黑时间：${escapeHtml(b.blockedAt)} · ${escapeHtml(b.reason || '已屏蔽其动态与私聊')}</div>
                </div>
                <button type="button" class="btn-outline-xs" data-action="unblock-user" data-uid="${escapeHtml(b.userId)}">移出黑名单</button>
              </div>
            `).join('') : `<div class="empty-mini">黑名单为空，在宠物档案或私聊右上角可拉黑不适用户</div>`}
          </div>

          <!-- 3. 举报中心记录（PRD 模块 7 硬性要求） -->
          <div class="section-subtitle" style="margin-top:14px;">举报反馈中心 (${ZYQStore.reports.length})</div>
          <div class="zyq-card settings-group">
            <div class="settings-row">
              <div>
                <strong>遇到违规内容或不当养宠行为？</strong>
                <div class="zyq-muted">支持对动态、宠友或私聊发起实名举报，24h 内必复核</div>
              </div>
              <button type="button" class="btn-outline-xs" data-action="open-report-modal" data-target-name="示例违规内容" data-target-uid="u_demo">发起举报</button>
            </div>
            ${ZYQStore.reports.map((rp) => `
              <div class="settings-row">
                <div>
                  <strong>举报对象：${escapeHtml(rp.targetName)}</strong>
                  <div class="zyq-muted">原因：${escapeHtml(rp.reason)} · ${escapeHtml(rp.time)}</div>
                </div>
                <span class="zyq-badge zyq-badge--warm">受理核查中</span>
              </div>
            `).join('')}
          </div>

          <!-- 4. 注销账号完整合规链路（小程序与应用商店硬性审核项） -->
          <div class="section-subtitle" style="margin-top:14px;">账号安全与合规</div>
          <div class="zyq-card settings-group">
            <div class="settings-row">
              <div>
                <strong style="color:#C2185B;">注销爪友圈账号</strong>
                <div class="zyq-muted">永久删除主人账号、名下所有宠物档案及社区数据</div>
              </div>
              <button type="button" class="btn-danger-xs" data-action="open-delete-account-modal">申请注销 ›</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* 屏幕 3：我的与设置主视图（100% 还原设计稿第 3 屏） */
  window.renderProfileView = function () {
    const sub = ZYQStore.state.profileSubPage;
    if (sub === 'myActivities') return renderMyActivitiesSubPage();
    if (sub === 'walkRecords') return renderWalkRecordsSubPage();
    if (sub === 'datingCard') return renderDatingCardSubPage();
    if (sub === 'settings') return renderSettingsSubPage();

    const me = ZYQStore.getUserById(ZYQStore.state.currentUserId);
    const myPets = ZYQStore.getMyPets();
    const activePet = ZYQStore.getActivePet();

    return `
      <div class="screen-view profile-view">
        <div class="screen-scroll" style="padding: 0 0 88px;">
          <!-- 暖橙渐变顶部区（还原设计稿第 3 屏） -->
          <section class="me-top-gradient">
            <div class="me-top-capsule-row">
              <span></span>
              ${ZYQIcons.mpCapsule}
            </div>

            <div class="me-owner-row">
              <img src="${escapeHtml(me.avatar)}" alt="${escapeHtml(me.nickname)}" class="me-owner-row__avatar" />
              <div class="me-owner-row__info">
                <h2>${escapeHtml(me.nickname)}</h2>
                <p>ID: ${escapeHtml(me.displayId)}</p>
              </div>
            </div>

            <!-- 多宠切换卡片组（七喜白卡 + 其他宠物 + 虚线添加毛孩子） -->
            <div class="me-pet-cards-row">
              ${myPets.map((pet) => {
                const isActive = pet.id === activePet.id;
                return `
                  <div class="me-pet-id-card ${isActive ? 'is-active' : ''}"
                       data-action="select-active-pet" data-pet-id="${pet.id}">
                    <img src="${escapeHtml(pet.avatar)}" alt="${escapeHtml(pet.name)}" />
                    <div class="me-pet-id-card__meta">
                      <div class="me-pet-id-card__name">
                        <strong>${escapeHtml(pet.name)}</strong>
                        <span class="me-pet-doc-btn" data-action="open-pet-profile" data-pet-id="${pet.id}">档案</span>
                      </div>
                      <span>${escapeHtml(pet.breed)}</span>
                      <span>${escapeHtml(pet.ageText)}</span>
                    </div>
                  </div>
                `;
              }).join('')}

              <button type="button" class="me-add-pet-dashed" data-action="open-onboarding">
                <span class="me-add-pet-dashed__plus">+</span>
                <span>添加毛孩子</span>
              </button>
            </div>
          </section>

          <div class="me-body-cards">
            <!-- 关注 / 粉丝 / 获赞 统计白卡 -->
            <div class="zyq-card me-stats-card">
              <div class="me-stat-col">
                <span class="zyq-muted">关注</span>
                <strong>${me.following}</strong>
              </div>
              <div class="me-stat-col">
                <span class="zyq-muted">粉丝</span>
                <strong>${me.followers}</strong>
              </div>
              <div class="me-stat-col">
                <span class="zyq-muted">获赞</span>
                <strong>${me.likesReceived}</strong>
              </div>
            </div>

            <!-- 四大核心功能菜单（还原设计稿第 3 屏图标、文案与顺序） -->
            <div class="me-menu-list">
              <button type="button" class="zyq-card me-nav-card" data-action="open-profile-sub" data-sub="myActivities">
                <div class="me-nav-card__left">
                  <span class="me-nav-icon">📅</span>
                  <span>我的活动</span>
                </div>
                <span class="me-nav-arrow">›</span>
              </button>

              <button type="button" class="zyq-card me-nav-card" data-action="open-profile-sub" data-sub="walkRecords">
                <div class="me-nav-card__left">
                  <span class="me-nav-icon">🐾</span>
                  <span>遛宠记录</span>
                </div>
                <span class="me-nav-arrow">›</span>
              </button>

              <button type="button" class="zyq-card me-nav-card" data-action="open-profile-sub" data-sub="datingCard">
                <div class="me-nav-card__left">
                  <span class="me-nav-icon">🧡</span>
                  <span>宠物相亲卡</span>
                </div>
                <span class="me-nav-arrow">›</span>
              </button>

              <button type="button" class="zyq-card me-nav-card" data-action="open-profile-sub" data-sub="settings">
                <div class="me-nav-card__left">
                  <span class="me-nav-icon">⚙️</span>
                  <span>设置</span>
                </div>
                <span class="me-nav-row-right">
                  <small class="zyq-muted">隐私/黑名单/注销</small>
                  <span class="me-nav-arrow">›</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  /* 使用 HTML5 Canvas 真实导出高清「宠物相亲/交友海报」PNG */
  window.downloadPetDatingPoster = function (petId, onDone) {
    const pet = ZYQStore.getPetById(petId) || ZYQStore.getActivePet();
    const slogan = ZYQStore.state.datingPosterSlogan || '';
    const theme = ZYQStore.state.datingPosterTheme || 'warm';

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 980;
    const ctx = canvas.getContext('2d');

    const palettes = {
      warm: ['#FF8A4C', '#FFF3E8', '#FF7A3D'],
      meadow: ['#589A67', '#EAF5EC', '#2E7D32'],
      blossom: ['#F0789C', '#FCE8EF', '#C2185B']
    };
    const [cTop, cBottom, cAccent] = palettes[theme] || palettes.warm;

    const grad = ctx.createLinearGradient(0, 0, 0, 980);
    grad.addColorStop(0, cTop);
    grad.addColorStop(0.45, cBottom);
    grad.addColorStop(1, '#FFF9F3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 980);

    /* 白色主卡底板 */
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(44, 110, 632, 810, 32);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px "PingFang SC", sans-serif';
    ctx.fillText('🐾 爪友圈 · 毛孩子相亲交友卡', 48, 72);

    const drawTextAndSave = () => {
      ctx.fillStyle = '#2C2623';
      ctx.font = 'bold 40px "PingFang SC", sans-serif';
      ctx.fillText(`你好呀，我是「${pet.name}」`, 84, 550);

      ctx.fillStyle = cAccent;
      ctx.font = 'bold 24px "PingFang SC", sans-serif';
      ctx.fillText(`${pet.breed} · ${pet.ageText} · ${pet.gender === 'male' ? '♂ 阳光弟弟' : '♀ 甜美妹妹'} · ${pet.vaccine_verified ? '✓ 已打疫苗' : ''}`, 84, 598);

      ctx.fillStyle = '#6E5E55';
      ctx.font = '22px "PingFang SC", sans-serif';
      ctx.fillText('性格标签：' + (pet.tags || []).map((t) => '#' + t).join('  '), 84, 646);

      /* 自动换行绘制宣言 */
      ctx.fillStyle = '#4A423E';
      ctx.font = '24px "PingFang SC", sans-serif';
      const maxWidth = 550;
      let line = '“';
      let y = 710;
      for (const ch of (slogan + '”')) {
        if (ctx.measureText(line + ch).width > maxWidth) {
          ctx.fillText(line, 84, y);
          line = ch;
          y += 36;
        } else {
          line += ch;
        }
      }
      if (line) ctx.fillText(line, 84, y);

      ctx.fillStyle = '#FFF3E8';
      ctx.beginPath();
      ctx.roundRect(84, 810, 552, 78, 18);
      ctx.fill();

      ctx.fillStyle = '#FF7A3D';
      ctx.font = 'bold 23px "PingFang SC", sans-serif';
      ctx.fillText(`📍 ${ZYQStore.state.currentCity}同城 · 来「爪友圈」约我周末去草坪奔跑吧！`, 108, 858);

      const link = document.createElement('a');
      link.download = `爪友圈_${pet.name}_交友相亲卡.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      if (onDone) onDone();
    };

    const img = new Image();
    img.onload = () => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(84, 150, 552, 340, 24);
      ctx.clip();
      ctx.drawImage(img, 84, 150, 552, 340);
      ctx.restore();
      drawTextAndSave();
    };
    img.onerror = drawTextAndSave;
    img.src = pet.avatar;
  };
})();
