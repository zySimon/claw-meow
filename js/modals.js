/* ==========================================================================
   爪友圈 (PawCircle) — 全模块闭环弹窗与抽屉库
   包含：1. 双身份切换器     2. 约个遛弯轻量卡与闭环   3. 宠物档案名片（含举报/拉黑/相亲卡）
         4. 30秒极速建档     5. 快速发布（内容安全）   6. 发起遛宠组队（UX流程3）
         7. 同城活动详情     8. 实名举报弹窗           9. 注销账号合规确认弹窗
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 1. 双身份切换器抽屉 */
  function renderPetSwitcherModal() {
    const myPets = ZYQStore.getMyPets();
    const activePet = ZYQStore.getActivePet();

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet" role="dialog" aria-label="切换出场毛孩子身份">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <h3 class="zyq-title">切换出场毛孩子身份</h3>
              <p class="zyq-muted">双身份架构：发动态、约遛、入队、私聊均以所选毛孩子出场</p>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>

          <div class="pet-switcher-list">
            ${myPets.map((pet) => {
              const isCurrent = pet.id === activePet.id;
              return `
                <button type="button" class="pet-switch-card ${isCurrent ? 'is-selected' : ''}"
                        data-action="select-active-pet" data-pet-id="${pet.id}">
                  <img src="${escapeHtml(pet.avatar)}" alt="${escapeHtml(pet.name)}" class="pet-switch-card__avatar" />
                  <div class="pet-switch-card__info">
                    <div class="pet-switch-card__row">
                      <strong>${escapeHtml(pet.name)}</strong>
                      ${pet.gender === 'male'
                        ? `<span class="zyq-badge zyq-badge--male">♂ 弟弟</span>`
                        : `<span class="zyq-badge zyq-badge--female">♀ 妹妹</span>`}
                      ${pet.vaccine_verified ? `<span class="zyq-badge zyq-badge--safe">已打疫苗</span>` : ''}
                    </div>
                    <div class="zyq-muted">${escapeHtml(pet.breed)} · ${escapeHtml(pet.ageText)} · ${(pet.tags || []).join(' / ')}</div>
                  </div>
                  <span class="pet-switch-card__check">${isCurrent ? '当前出场' : '切换'}</span>
                </button>
              `;
            }).join('')}
          </div>

          <button type="button" class="btn-dashed-add-pet" data-action="open-onboarding">
            + 添加新毛孩子档案（30 秒极速建档）
          </button>
        </div>
      </div>
    `;
  }

  /* 2. 同城「约个遛弯」轻量卡片弹窗 + 发送后接受/婉拒闭环 */
  function renderWalkInviteModal(payload) {
    const targetPet = ZYQStore.getPetById(payload && payload.targetPetId) || ZYQStore.getNearbyPets()[0];
    const myPets = ZYQStore.getMyPets();
    const chosenMyPetId = (payload && payload.myPetId) || ZYQStore.state.activePetId;
    const chosenTime = (payload && payload.walkTime) || '今天 17:30';
    const chosenPark = (payload && payload.walkPark) || (targetPet.walkSpot || '天鹅湖公园南草坪');
    const noteText = (payload && payload.note) ?? `嗨 ${targetPet.name}！我家毛孩子性格超温和，全程牵绳，一起去草坪跑跑呀~`;
    const sentInvite = payload && payload.sentInvite;

    if (sentInvite) {
      return `
        <div class="modal-backdrop" data-action="close-modal-backdrop">
          <div class="bottom-sheet" role="dialog" aria-label="约遛邀请已发出">
            <div class="sheet-handle"></div>
            <div class="walk-result-box">
              <div class="walk-result-box__badge">🐾 约遛卡片已投递至「消息中心 - 私聊」</div>
              <div class="walk-ticket-card">
                <div class="walk-ticket-card__pair">
                  <div class="pair-pet">
                    <img src="${escapeHtml(sentInvite.myPetAvatar)}" alt="" />
                    <span>${escapeHtml(sentInvite.myPetName)}</span>
                  </div>
                  <div class="pair-connector">── 约个遛弯 ──►</div>
                  <div class="pair-pet">
                    <img src="${escapeHtml(targetPet.avatar)}" alt="" />
                    <span>${escapeHtml(targetPet.name)}</span>
                  </div>
                </div>
                <div class="walk-ticket-card__meta">
                  <div>🕒 时间：<strong>${escapeHtml(sentInvite.walkTime)}</strong></div>
                  <div>📍 地点：<strong>${escapeHtml(sentInvite.walkLocation)}</strong></div>
                  <div>💬 附言：${escapeHtml(sentInvite.note)}</div>
                </div>

                ${sentInvite.simReply === 'accepted' ? `
                  <div class="sim-feedback sim-feedback--ok">
                    <strong>🎉 对方已点击「接受」！</strong>
                    <p>已开启与 @${escapeHtml(targetPet.name)} 的遛宠私聊，并生成日程提醒。</p>
                  </div>
                ` : sentInvite.simReply === 'declined' ? `
                  <div class="sim-feedback sim-feedback--gentle">
                    <strong>🌤️ 温和回执提示</strong>
                    <p>对方该时段暂不方便，期待下次好天气草坪偶遇~</p>
                  </div>
                ` : `
                  <div class="sim-demo-bar">
                    <span class="zyq-muted">体验 UX 闭环分支（模拟对方在消息中心操作）：</span>
                    <div class="sim-demo-bar__btns">
                      <button type="button" class="btn-sim-accept"
                              data-action="sim-walk-response" data-reply="accepted"
                              data-conv-id="${sentInvite.convId}" data-msg-id="${sentInvite.msgId}">
                        ✓ 模拟对方「接受」
                      </button>
                      <button type="button" class="btn-sim-decline"
                              data-action="sim-walk-response" data-reply="declined"
                              data-conv-id="${sentInvite.convId}" data-msg-id="${sentInvite.msgId}">
                        ✕ 模拟对方「婉拒」
                      </button>
                    </div>
                  </div>
                `}
              </div>

              <div class="profile-bottom-cta">
                <button type="button" class="btn-secondary-warm" data-action="open-chat-room" data-conv-id="${sentInvite.convId}">
                  去私聊查看
                </button>
                <button type="button" class="btn-brand-flex" data-action="close-modal">完成返回</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    const timeOptions = ['今天 17:30', '今晚 19:30', '周六 15:00', '周日 16:30'];

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet" role="dialog" aria-label="发起约个遛弯">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div class="walk-target-head">
              <img src="${escapeHtml(targetPet.avatar)}" alt="${escapeHtml(targetPet.name)}" class="walk-target-head__img" />
              <div>
                <h3 class="zyq-title">约「${escapeHtml(targetPet.name)}」一起遛弯</h3>
                <div class="zyq-muted">
                  ${escapeHtml(targetPet.breed)} · 约 ${targetPet.fuzzyDistanceM || 320}m
                  ${targetPet.vaccine_verified ? ' · <span style="color:#2E7D32;font-weight:600;">✓ 已完成疫苗认证</span>' : ''}
                </div>
              </div>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>

          <form class="walk-form" data-form="send-walk-invite" data-target-pet-id="${targetPet.id}">
            <div class="form-block">
              <label class="form-label">选择我家出镜毛孩子</label>
              <div class="mini-pet-selector">
                ${myPets.map((mp) => `
                  <button type="button"
                          class="mini-pet-chip ${mp.id === chosenMyPetId ? 'is-selected' : ''}"
                          data-action="pick-walk-mypet" data-my-pet-id="${mp.id}">
                    <img src="${escapeHtml(mp.avatar)}" alt="" />
                    <span>${escapeHtml(mp.name)} ${mp.gender === 'male' ? '♂' : '♀'}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-block">
              <label class="form-label">选择约遛时间</label>
              <div class="chip-grid-4">
                ${timeOptions.map((t) => `
                  <button type="button"
                          class="option-chip ${chosenTime === t ? 'is-selected' : ''}"
                          data-action="pick-walk-time" data-time="${t}">${t}</button>
                `).join('')}
              </div>
            </div>

            <div class="form-block">
              <label class="form-label">选择碰面公园 / 草坪</label>
              <div class="park-option-list">
                ${ZYQStore.parks.map((pk) => `
                  <button type="button"
                          class="park-option ${chosenPark === pk.name ? 'is-selected' : ''}"
                          data-action="pick-walk-park" data-park="${escapeHtml(pk.name)}">
                    <span>📍 ${escapeHtml(pk.name)} <small>${escapeHtml(pk.tag)}</small></span>
                    <span class="zyq-muted">${pk.distance}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-block">
              <label class="form-label">暖心附言</label>
              <textarea name="walkNote" rows="2" class="warm-textarea">${escapeHtml(noteText)}</textarea>
            </div>

            <div class="walk-safety-promise">
              <span class="zyq-badge zyq-badge--safe">✓ 承诺全程牵绳</span>
              <span class="zyq-badge zyq-badge--safe">✓ 携带拾便袋</span>
              <span class="zyq-badge zyq-badge--safe">✓ 非发情/生病期</span>
            </div>

            <button type="submit" class="btn-brand-block">🐾 发送轻量约遛卡片</button>
          </form>
        </div>
      </div>
    `;
  }

  /* 3. 宠物档案名片抽屉（含疫苗本认证角标、动态/相册双 Tab、相亲卡、举报与拉黑） */
  function renderPetProfileModal(payload) {
    const pet = ZYQStore.getPetById(payload && payload.petId) || ZYQStore.getActivePet();
    const owner = ZYQStore.getUserById(pet.user_id);
    const isMine = pet.user_id === ZYQStore.state.currentUserId;
    const subTab = (payload && payload.profileTab) || 'posts';
    const showPoster = payload && payload.showPoster;
    const petPosts = ZYQStore.posts.filter((p) => p.pet_id === pet.id);
    const albumImgs = pet.album && pet.album.length ? pet.album : [pet.avatar];

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet bottom-sheet--tall" role="dialog" aria-label="宠物档案名片">
          <div class="sheet-handle"></div>
          <div class="pet-profile-hero">
            <button type="button" class="sheet-close sheet-close--floating" data-action="close-modal">${ZYQIcons.close}</button>

            <div class="pet-profile-card">
              <div class="pet-profile-card__top">
                <div class="pet-profile-avatar-box">
                  <img src="${escapeHtml(pet.avatar)}" alt="${escapeHtml(pet.name)}" />
                  ${pet.vaccine_verified ? `<span class="vaccine-ribbon">🛡️ 疫苗本已认证</span>` : ''}
                </div>
                <div class="pet-profile-card__meta">
                  <div class="pet-profile-card__name">
                    <h3>${escapeHtml(pet.name)}</h3>
                    ${pet.gender === 'male'
                      ? `<span class="zyq-badge zyq-badge--male">♂ 男孩子</span>`
                      : `<span class="zyq-badge zyq-badge--female">♀ 女孩子</span>`}
                  </div>
                  <div class="zyq-body">${escapeHtml(pet.breed)} · ${escapeHtml(pet.ageText)}</div>
                  <div class="pet-profile-badges">
                    ${pet.vaccine_verified ? `<span class="zyq-badge zyq-badge--safe">✓ 狂犬+联苗齐全</span>` : ''}
                    <span class="zyq-badge ${pet.neutered ? 'zyq-badge--safe' : 'zyq-badge--warm'}">${pet.neutered ? '已绝育' : '未绝育'}</span>
                    ${pet.fuzzyDistanceM ? `<span class="zyq-badge zyq-badge--warm">距你约 ${pet.fuzzyDistanceM}m</span>` : ''}
                  </div>
                </div>
              </div>

              <p class="pet-profile-bio">“${escapeHtml(pet.bio || '超级期待认识同城可爱的毛孩子新朋友！')}”</p>

              <div class="pet-profile-tags">
                ${(pet.tags || []).map((t) => `<span class="pet-trait-tag"># ${escapeHtml(t)}</span>`).join('')}
              </div>

              <div class="owner-mini-bar">
                <img src="${escapeHtml(owner ? owner.avatar : '')}" alt="" />
                <div class="owner-mini-bar__text">
                  <strong>铲屎官：${escapeHtml(owner ? owner.nickname : '爱宠主人')}</strong>
                  <span class="zyq-muted">${escapeHtml(owner ? owner.city : '合肥')} · 遛宠信用极好</span>
                </div>
                <button type="button" class="btn-poster-card" data-action="toggle-pet-poster" data-pet-id="${pet.id}">
                  ${showPoster ? '收起交友卡' : '🪪 相亲交友卡'}
                </button>
              </div>

              ${!isMine ? `
                <div class="profile-safety-links">
                  <button type="button" data-action="open-report-modal" data-target-name="${escapeHtml(pet.name)}" data-target-uid="${pet.user_id}">⚠️ 举报该档案</button>
                  <span>·</span>
                  <button type="button" data-action="block-user" data-target-uid="${pet.user_id}" data-target-name="${escapeHtml(pet.name)}">🚫 拉黑该宠主</button>
                </div>
              ` : ''}
            </div>

            ${showPoster ? `
              <div class="dating-poster-preview">
                <div class="dating-poster-preview__tag">✦ 爪友圈 · 毛孩子相亲/交友名片 ✦</div>
                <div class="dating-poster-preview__row">
                  <img src="${escapeHtml(pet.avatar)}" alt="" />
                  <div>
                    <h4>你好呀，我是「${escapeHtml(pet.name)}」</h4>
                    <p>${escapeHtml(pet.breed)} · ${escapeHtml(pet.ageText)} · ${(pet.tags || []).join(' / ')}</p>
                    <p class="poster-tip">微信搜「爪友圈」约我周末草坪奔跑吧 🐾</p>
                  </div>
                </div>
              </div>
            ` : ''}

            <div class="profile-subtabs">
              <button type="button" class="profile-subtab ${subTab === 'posts' ? 'is-active' : ''}"
                      data-action="switch-profile-tab" data-pet-id="${pet.id}" data-subtab="posts">
                动态 (${petPosts.length})
              </button>
              <button type="button" class="profile-subtab ${subTab === 'album' ? 'is-active' : ''}"
                      data-action="switch-profile-tab" data-pet-id="${pet.id}" data-subtab="album">
                相册 (${albumImgs.length})
              </button>
            </div>

            <div class="profile-subcontent">
              ${subTab === 'posts' ? (
                petPosts.length > 0 ? petPosts.map((p) => `
                  <div class="mini-post-row">
                    <img src="${escapeHtml(p.media_urls[0])}" alt="" />
                    <div>
                      <p>${escapeHtml(p.content.slice(0, 52))}...</p>
                      <span class="zyq-muted">${escapeHtml(p.created_text)} · ❤️ ${p.like_count}</span>
                    </div>
                  </div>
                `).join('') : `<div class="zyq-muted" style="text-align:center;padding:14px 0;">近期正在努力营业拍美照中~</div>`
              ) : `
                <div class="profile-album-grid">
                  ${albumImgs.map((img) => `<img src="${escapeHtml(img)}" alt="宠物相册" data-action="open-lightbox" data-img-url="${escapeHtml(img)}" />`).join('')}
                </div>
              `}
            </div>

            <div class="profile-bottom-cta">
              ${isMine ? `
                <button type="button" class="btn-secondary-warm" data-action="jump-poster-studio" data-pet-id="${pet.id}">
                  下载高清相亲卡
                </button>
                <button type="button" class="btn-brand-flex" data-action="select-active-pet" data-pet-id="${pet.id}">
                  以「${escapeHtml(pet.name)}」身份出场
                </button>
              ` : `
                <button type="button" class="btn-secondary-warm" data-action="toggle-follow" data-pet-id="${pet.id}">
                  ${pet.followed ? '✓ 已关注' : '+ 关注TA'}
                </button>
                <button type="button" class="btn-brand-flex" data-action="open-walk-invite" data-pet-id="${pet.id}">
                  🐾 约「${escapeHtml(pet.name)}」遛弯
                </button>
              `}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* 4. 30 秒极速建档引导弹窗（PRD UX 流程 1） */
  function renderOnboardingModal(payload) {
    const draft = payload || {
      avatarPreset: 'shiba',
      species: 'dog',
      gender: 'male',
      name: '',
      breed: '柴犬',
      tags: ['社牛本牛', '温顺亲人', '爱玩飞盘']
    };
    const allTags = ['社牛本牛', '温顺亲人', '爱玩飞盘', '慢热甜妹', '贪吃小猪', '随行牵绳', '小型犬友好', '好奇宝宝'];
    const avatarChoices = [
      { key: 'shiba', label: '元气小柴', url: './assets/images/puppy_party.jpg' },
      { key: 'golden', label: '阳光金毛', url: './assets/images/golden_park.jpg' },
      { key: 'corgi', label: '微笑柯基', url: './assets/images/corgi_walk.jpg' },
      { key: 'ragdoll', label: '仙女布偶', url: './assets/images/ragdoll_sun.jpg' },
      { key: 'british', label: '金渐层喵', url: './assets/images/british_cat.jpg' }
    ];
    const selectedAvatarObj = avatarChoices.find((a) => a.key === draft.avatarPreset) || avatarChoices[0];

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet bottom-sheet--tall" role="dialog" aria-label="30秒创建宠物名片">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <span class="zyq-badge zyq-badge--warm">⏱️ 30 秒极速建档</span>
              <h3 class="zyq-title" style="margin-top:4px;">生成毛孩子专属社交名片</h3>
            </div>
            <button type="button" class="btn-skip-onboard" data-action="close-modal">暂先跳过</button>
          </div>

          <form class="onboard-form" data-form="create-pet-card">
            <div class="form-block">
              <label class="form-label">1. 选择宠物头像</label>
              <div class="avatar-preset-row">
                ${avatarChoices.map((av) => `
                  <button type="button" class="avatar-preset-item ${draft.avatarPreset === av.key ? 'is-selected' : ''}"
                          data-action="onboard-pick-avatar" data-avatar-key="${av.key}">
                    <img src="${av.url}" alt="${av.label}" />
                    <span>${av.label}</span>
                  </button>
                `).join('')}
              </div>
              <input type="hidden" name="avatarUrl" value="${selectedAvatarObj.url}" />
            </div>

            <div class="form-row-2">
              <div class="form-block">
                <label class="form-label">2. 毛孩子昵称</label>
                <input type="text" name="petName" class="warm-input" placeholder="如：豆包 / 橘座" value="${escapeHtml(draft.name || '')}" required />
              </div>
              <div class="form-block">
                <label class="form-label">品种</label>
                <input type="text" name="petBreed" class="warm-input" placeholder="如：柴犬 / 英短" value="${escapeHtml(draft.breed || '柴犬')}" required />
              </div>
            </div>

            <div class="form-row-2">
              <div class="form-block">
                <label class="form-label">3. 物种</label>
                <div class="chip-grid-2">
                  <button type="button" class="option-chip ${draft.species === 'dog' ? 'is-selected' : ''}"
                          data-action="onboard-pick-species" data-species="dog">🐶 汪星人</button>
                  <button type="button" class="option-chip ${draft.species === 'cat' ? 'is-selected' : ''}"
                          data-action="onboard-pick-species" data-species="cat">🐱 喵星人</button>
                </div>
              </div>
              <div class="form-block">
                <label class="form-label">性别</label>
                <div class="chip-grid-2">
                  <button type="button" class="option-chip ${draft.gender === 'male' ? 'is-selected' : ''}"
                          data-action="onboard-pick-gender" data-gender="male">♂ 弟弟</button>
                  <button type="button" class="option-chip ${draft.gender === 'female' ? 'is-selected' : ''}"
                          data-action="onboard-pick-gender" data-gender="female">♀ 妹妹</button>
                </div>
              </div>
            </div>

            <div class="form-block">
              <label class="form-label">4. 点选 3 个性格标签（已选 ${(draft.tags || []).length}/3）</label>
              <div class="tag-picker-wrap">
                ${allTags.map((t) => `
                  <button type="button" class="tag-pick-chip ${(draft.tags || []).includes(t) ? 'is-selected' : ''}"
                          data-action="onboard-toggle-tag" data-tag="${t}">${t}</button>
                `).join('')}
              </div>
            </div>

            <button type="submit" class="btn-brand-block">✨ 生成宠物名片并立即出场</button>
          </form>
        </div>
      </div>
    `;
  }

  /* 5. 快速发布动态（含内容安全 API 自动审核拦截） */
  function renderPublishModal(payload) {
    const myPets = ZYQStore.getMyPets();
    const draft = payload || {
      petId: ZYQStore.state.activePetId,
      mediaUrl: './assets/images/lawn_event.jpg',
      topic: '遛狗',
      location: '合肥·天鹅湖公园南草坪',
      content: '',
      auditError: ''
    };

    const samplePhotos = [
      { url: './assets/images/lawn_event.jpg', label: '草坪奔跑' },
      { url: './assets/images/golden_park.jpg', label: '飞盘接龙' },
      { url: './assets/images/corgi_walk.jpg', label: '结伴遛弯' },
      { url: './assets/images/ragdoll_sun.jpg', label: '午后晒猫' }
    ];

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet bottom-sheet--tall" role="dialog" aria-label="发布毛孩子动态">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <h3 class="zyq-title">晒出毛孩子日常</h3>
              <p class="zyq-muted">最多 9 图 / 15–60s 短视频 · 发布前自动通过内容安全守护</p>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>

          <form class="publish-form" data-form="publish-post">
            <div class="form-block">
              <label class="form-label">关联出镜毛孩子</label>
              <div class="mini-pet-selector">
                ${myPets.map((mp) => `
                  <button type="button" class="mini-pet-chip ${mp.id === draft.petId ? 'is-selected' : ''}"
                          data-action="pub-pick-pet" data-pet-id="${mp.id}">
                    <img src="${escapeHtml(mp.avatar)}" alt="" />
                    <span>${escapeHtml(mp.name)}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-block">
              <label class="form-label">正文内容</label>
              <textarea name="postContent" rows="3" class="warm-textarea"
                        placeholder="分享今天和毛孩子的治愈瞬间...（输入“代购微商”可测试内容安全拦截）"
                        required>${escapeHtml(draft.content || '')}</textarea>
              ${draft.auditError ? `<div class="audit-error-tip">🛡️ 内容安全拦截：${escapeHtml(draft.auditError)}</div>` : ''}
            </div>

            <div class="form-block">
              <label class="form-label">选择配图预览</label>
              <div class="pub-photo-grid">
                ${samplePhotos.map((ph) => `
                  <button type="button" class="pub-photo-choice ${draft.mediaUrl === ph.url ? 'is-selected' : ''}"
                          data-action="pub-pick-photo" data-url="${ph.url}">
                    <img src="${ph.url}" alt="${ph.label}" />
                    <span>${ph.label}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-row-2">
              <div class="form-block">
                <label class="form-label">话题标签</label>
                <div class="tag-picker-wrap">
                  ${['遛狗', '日常', '萌宠', '养宠经验'].map((tp) => `
                    <button type="button" class="tag-pick-chip ${draft.topic === tp ? 'is-selected' : ''}"
                            data-action="pub-pick-topic" data-topic="${tp}">#${tp}</button>
                  `).join('')}
                </div>
              </div>
              <div class="form-block">
                <label class="form-label">LBS 位置打卡</label>
                <select name="postLocation" class="warm-input">
                  <option value="合肥·天鹅湖公园南草坪">📍 合肥·天鹅湖公园南草坪</option>
                  <option value="合肥·骆岗中央公园萌宠乐园">📍 合肥·骆岗中央公园萌宠乐园</option>
                  <option value="合肥·绿轴公园阳光草坪">📍 合肥·绿轴公园阳光草坪</option>
                </select>
              </div>
            </div>

            <button type="submit" class="btn-brand-block">🐾 立即发布到首页社区</button>
          </form>
        </div>
      </div>
    `;
  }

  /* 6. 发起遛宠组队弹窗（PRD UX 流程 3 发起人完整链路） */
  function renderCreateTeamModal(payload) {
    const activePet = ZYQStore.getActivePet();
    const draft = payload || {
      park: '天鹅湖公园南草坪',
      maxMembers: 8,
      safetyTags: ['需牵绳', '已打疫苗', '禁发情期'],
      title: ''
    };
    const ruleChoices = ['需牵绳', '已打疫苗', '禁发情期', '备拾便袋', '中小型犬优先'];

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet bottom-sheet--tall" role="dialog" aria-label="发起遛宠组队">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <span class="zyq-badge zyq-badge--warm">🚩 队长：${escapeHtml(activePet.name)}</span>
              <h3 class="zyq-title" style="margin-top:4px;">发起同城遛宠组队</h3>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>

          <form data-form="create-walk-team">
            <div class="form-block">
              <label class="form-label">1. 组队标题</label>
              <input type="text" name="teamTitle" class="warm-input"
                     placeholder="如：周六傍晚绿轴公园阳光遛狗局"
                     value="${escapeHtml(draft.title || '')}" required />
            </div>

            <div class="form-block">
              <label class="form-label">2. 选择公园 / 草坪路线</label>
              <div class="park-option-list">
                ${ZYQStore.parks.map((pk) => `
                  <button type="button" class="park-option ${draft.park === pk.name ? 'is-selected' : ''}"
                          data-action="team-pick-park" data-park="${escapeHtml(pk.name)}">
                    <span>📍 ${escapeHtml(pk.name)} <small>${escapeHtml(pk.tag)}</small></span>
                    <span class="zyq-muted">${pk.distance}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-row-2">
              <div class="form-block">
                <label class="form-label">3. 出发时间</label>
                <input type="text" name="teamTime" class="warm-input" value="周日 16:00" required />
              </div>
              <div class="form-block">
                <label class="form-label">人数上限</label>
                <div class="chip-grid-3">
                  ${[6, 8, 12].map((num) => `
                    <button type="button" class="option-chip ${draft.maxMembers === num ? 'is-selected' : ''}"
                            data-action="team-pick-max" data-max="${num}">${num}人</button>
                  `).join('')}
                </div>
              </div>
            </div>

            <div class="form-block">
              <label class="form-label">4. 勾选安全守则标签（必选）</label>
              <div class="tag-picker-wrap">
                ${ruleChoices.map((r) => `
                  <button type="button" class="tag-pick-chip ${(draft.safetyTags || []).includes(r) ? 'is-selected' : ''}"
                          data-action="team-toggle-safety" data-rule="${r}">✓ ${r}</button>
                `).join('')}
              </div>
            </div>

            <button type="submit" class="btn-brand-block">🚩 发布组队并生成路线页</button>
          </form>
        </div>
      </div>
    `;
  }

  /* 7. 同城活动详情弹窗 */
  function renderEventDetailModal(payload) {
    const ev = ZYQStore.walk_teams.find((x) => x.id === (payload && payload.eventId)) || ZYQStore.getEventsList()[0];
    const activePet = ZYQStore.getActivePet();

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet" role="dialog" aria-label="同城活动详情">
          <div class="sheet-handle"></div>
          <img src="${escapeHtml(ev.cover_url)}" alt="" style="width:100%;height:165px;border-radius:14px;margin-bottom:12px;" />
          <h3 class="zyq-title">${escapeHtml(ev.title)}</h3>
          <div class="zyq-muted" style="margin:6px 0 10px;">
            🕒 ${escapeHtml(ev.start_time)} · 📍 ${escapeHtml(ev.detail_address || ev.location_name)}
          </div>
          <p class="zyq-body" style="background:#FFFFFF;padding:10px;border-radius:12px;margin-bottom:10px;">
            ${escapeHtml(ev.desc)}
          </p>
          <div class="walk-safety-promise">
            ${(ev.safety_tags || []).map((t) => `<span class="zyq-badge zyq-badge--safe">✓ ${escapeHtml(t)}</span>`).join('')}
            <span class="zyq-badge zyq-badge--warm">已报 ${ev.current_members}/${ev.max_members} 人</span>
          </div>
          <div class="profile-bottom-cta">
            <button type="button" class="btn-secondary-warm" data-action="close-modal">关闭</button>
            <button type="button" class="btn-brand-flex" data-action="toggle-event-signup" data-event-id="${ev.id}">
              ${ev.joined ? '已报名（点此取消）' : `派「${escapeHtml(activePet.name)}」免费报名`}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  /* 8. 实名举报弹窗（PRD 模块 7 硬性合规链路） */
  function renderReportModal(payload) {
    const targetName = (payload && payload.targetName) || '违规对象';
    const selectedReason = (payload && payload.reason) || '微商营销 / 虚假广告';
    const reasons = ['微商营销 / 虚假广告', '不文明养宠（拒不牵绳/恶意惊吓）', '疑似虐待或伤害动物', '色情低俗或人身攻击'];

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet" role="dialog" aria-label="举报反馈">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <h3 class="zyq-title">举报「${escapeHtml(targetName)}」</h3>
              <p class="zyq-muted">爪友圈安全团队将在 24 小时内人工核查并反馈结果</p>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>

          <form data-form="submit-report">
            <div class="form-block">
              <label class="form-label">选择违规原因</label>
              <div class="park-option-list">
                ${reasons.map((rs) => `
                  <button type="button" class="park-option ${selectedReason === rs ? 'is-selected' : ''}"
                          data-action="pick-report-reason" data-reason="${rs}">
                    <span>${rs}</span>
                    <span>${selectedReason === rs ? '✓' : ''}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-block">
              <label class="form-label">补充说明（选填）</label>
              <textarea name="reportNote" rows="2" class="warm-textarea" placeholder="请描述具体情况以便平台快速核实处理..."></textarea>
            </div>

            <button type="submit" class="btn-brand-block">提交举报并屏蔽该内容</button>
          </form>
        </div>
      </div>
    `;
  }

  /* 9. 注销账号合规确认弹窗（PRD 模块 7 硬性合规链路） */
  function renderDeleteAccountModal() {
    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet" role="dialog" aria-label="注销账号确认">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <h3 class="zyq-title" style="color:#C2185B;">⚠️ 申请注销爪友圈账号</h3>
              <p class="zyq-muted">请仔细阅读以下重要资产与数据清理说明</p>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>

          <div class="delete-warn-box">
            <p>1. 账号名下绑定的全部宠物档案（七喜、糯米等）及疫苗认证信息将被清空；</p>
            <p>2. 已发布的社区图文/短视频动态、粉丝关注关系及群聊记录将无法恢复；</p>
            <p>3. 提交后享 7 天冷静期，期间随时可撤销申请。</p>
          </div>

          <form data-form="confirm-delete-account" style="margin-top:12px;">
            <div class="form-block">
              <label class="form-label">请输入「确认注销」以继续</label>
              <input type="text" name="confirmWord" class="warm-input" placeholder="确认注销" required />
            </div>
            <div class="profile-bottom-cta">
              <button type="button" class="btn-secondary-warm" data-action="close-modal">我再想想</button>
              <button type="submit" class="btn-danger-solid">确认申请注销</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  /* 城市选择与高清大图灯箱 */
  function renderCityPickerModal() {
    const state = ZYQStore.state;
    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet" role="dialog" aria-label="选择同城定位">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <h3 class="zyq-title">切换同城社区定位</h3>
              <p class="zyq-muted">开启定位展示同城宠友与草坪局，关闭则回退展示热门城市</p>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>
          <div class="city-grid">
            ${ZYQStore.cities.map((c) => `
              <button type="button" class="city-card ${state.locationGranted && state.currentCity === c.name ? 'is-selected' : ''}"
                      data-action="select-city" data-city="${c.name}">
                <div class="city-card__name">📍 ${c.name}</div>
                <div class="zyq-muted">${c.district} · ${c.activePets} 只活跃毛孩</div>
              </button>
            `).join('')}
          </div>
          <label class="loc-perm-row">
            <span>模拟开启同城定位授权（LBS）</span>
            <input type="checkbox" data-change="toggle-location-perm" ${state.locationGranted ? 'checked' : ''} />
          </label>
        </div>
      </div>
    `;
  }

  function renderLightboxModal(payload) {
    return `
      <div class="modal-backdrop modal-backdrop--dark" data-action="close-modal-backdrop">
        <div class="lightbox-box">
          <img src="${escapeHtml(payload && payload.imgUrl)}" alt="大图预览" />
          ${payload && payload.caption ? `<p>${escapeHtml(payload.caption)}</p>` : ''}
          <button type="button" class="lightbox-close" data-action="close-modal">关闭预览</button>
        </div>
      </div>
    `;
  }

  function renderDbInspectorModal() {
    const stats = ZYQStore.state.dbStats || { engine: 'SQLite WAL', dbSizeKb: 0, counts: {} };
    const counts = stats.counts || {};
    const rows = [
      ['users（主人账号表）', counts.users ?? ZYQStore.users.length],
      ['pets（多宠档案表 · 200-500m服务端脱敏）', counts.pets ?? ZYQStore.pets.length],
      ['posts（社区图文/短视频表）', counts.posts ?? ZYQStore.posts.length],
      ['post_comments（一级与二级回复表）', counts.post_comments ?? 4],
      ['walk_teams（同城活动与遛宠组队表）', counts.walk_teams ?? ZYQStore.walk_teams.length],
      ['messages（IM私聊/群聊与约遛卡片表）', counts.messages ?? 7],
      ['walk_records（遛宠打卡足迹表）', counts.walk_records ?? ZYQStore.walkRecords.length]
    ];

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="bottom-sheet" role="dialog" aria-label="SQLite数据库实时状态">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <span class="zyq-badge zyq-badge--safe">🟢 ${escapeHtml(stats.engine || 'SQLite WAL')} 已连接</span>
              <h3 class="zyq-title" style="margin-top:4px;">SQLite 数据库持久化看板</h3>
              <p class="zyq-muted">库文件：data/zhuayouquan.db（${stats.dbSizeKb || 32} KB）· 刷新浏览器数据不丢失</p>
            </div>
            <button type="button" class="sheet-close" data-action="close-modal">${ZYQIcons.close}</button>
          </div>

          <div class="zyq-card settings-group" style="margin-bottom:14px;">
            ${rows.map(([label, cnt]) => `
              <div class="settings-row">
                <span>${escapeHtml(label)}</span>
                <strong style="color:var(--brand-primary);">${cnt} 条</strong>
              </div>
            `).join('')}
          </div>

          <div class="profile-bottom-cta">
            <button type="button" class="btn-secondary-warm" data-action="reset-sqlite-demo">
              🔄 重置初始种子数据
            </button>
            <button type="button" class="btn-brand-flex" data-action="close-modal">继续体验</button>
          </div>
        </div>
      </div>
    `;
  }

  window.renderActiveModal = function () {
    const { activeModal, modalPayload } = ZYQStore.state;
    if (!activeModal) return '';
    switch (activeModal) {
      case 'petSwitcher':   return renderPetSwitcherModal();
      case 'walkInvite':    return renderWalkInviteModal(modalPayload);
      case 'petProfile':    return renderPetProfileModal(modalPayload);
      case 'onboarding':    return renderOnboardingModal(modalPayload);
      case 'publish':       return renderPublishModal(modalPayload);
      case 'createTeam':    return renderCreateTeamModal(modalPayload);
      case 'eventDetail':   return renderEventDetailModal(modalPayload);
      case 'report':        return renderReportModal(modalPayload);
      case 'deleteAccount': return renderDeleteAccountModal();
      case 'cityPicker':    return renderCityPickerModal();
      case 'lightbox':      return renderLightboxModal(modalPayload);
      case 'dbInspector':   return renderDbInspectorModal();
      default:              return '';
    }
  };
})();
