/* ==========================================================================
   爪友圈 (PawCircle) — 模块 1：首页社区 (Home Community)
   覆盖：推荐/关注/热门流、城市定位切换、全局搜索、双身份提示、图文/短视频卡片、
         点赞/收藏/转发、评论与二级回复楼中楼、点击宠物头像直达宠物档案页
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderGenderBadge(gender) {
    return gender === 'male'
      ? `<span class="zyq-badge zyq-badge--male" title="公宠">♂ 弟弟</span>`
      : `<span class="zyq-badge zyq-badge--female" title="母宠">♀ 妹妹</span>`;
  }

  function countTotalComments(post) {
    let total = (post.comments || []).length;
    (post.comments || []).forEach((c) => {
      total += (c.replies || []).length;
    });
    return total;
  }

  function renderMediaBlock(post) {
    const isPlaying = ZYQStore.state.playingVideoPostId === post.id;
    if (post.media_type === 'video') {
      const cover = post.media_urls[0];
      return `
        <div class="post-video ${isPlaying ? 'is-playing' : ''}" data-action="toggle-video" data-post-id="${post.id}">
          <img src="${cover}" alt="短视频封面" class="post-video__img" loading="lazy" />
          <div class="post-video__overlay">
            <span class="post-video__tag">🎬 短视频动态</span>
            <button type="button" class="post-video__playbtn" aria-label="播放短视频">
              ${isPlaying ? '<span class="video-eq"><i></i><i></i><i></i></span>' : ZYQIcons.play}
            </button>
            <span class="post-video__duration">${isPlaying ? '播放中 · 点击暂停' : escapeHtml(post.video_duration || '00:28')}</span>
          </div>
          ${isPlaying ? `<div class="post-video__progress"><div class="post-video__progress-bar"></div></div>` : ''}
        </div>
      `;
    }

    const urls = post.media_urls || [];
    if (!urls.length) return '';
    const gridClass = urls.length === 1 ? 'post-media--single' : urls.length === 2 ? 'post-media--double' : 'post-media--grid';
    return `
      <div class="post-media ${gridClass}">
        ${urls.map((url, idx) => `
          <div class="post-media__item" data-action="open-lightbox" data-img-url="${escapeHtml(url)}" data-caption="${escapeHtml(post.content.slice(0, 36))}">
            <img src="${escapeHtml(url)}" alt="宠物动态配图 ${idx + 1}" loading="lazy" />
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderCommentDrawer(post, activePet) {
    if (ZYQStore.state.expandedCommentsPostId !== post.id) return '';
    const replying = ZYQStore.state.replyingTo && ZYQStore.state.replyingTo.postId === post.id
      ? ZYQStore.state.replyingTo
      : null;

    const placeholder = replying
      ? `以「${activePet.name}」回复 @${replying.replyToPetName}...`
      : `以「${activePet.name}」的身份夸夸毛孩子...`;

    return `
      <div class="post-comments">
        <div class="post-comments__header">
          <span>全部互动评论 (${countTotalComments(post)})</span>
          ${replying ? `<button type="button" class="link-cancel-reply" data-action="cancel-reply">取消回复 @${escapeHtml(replying.replyToPetName)}</button>` : ''}
        </div>

        ${(post.comments || []).length === 0 ? `
          <div class="post-comments__empty">还没有脚印，快来用「${escapeHtml(activePet.name)}」留下第一条爪印吧 🐾</div>
        ` : `
          <div class="comment-list">
            ${post.comments.map((c) => `
              <div class="comment-item">
                <img src="${escapeHtml(c.pet_avatar || activePet.avatar)}" alt="${escapeHtml(c.pet_name)}"
                     class="comment-item__avatar" data-action="open-pet-profile" data-pet-id="${c.pet_id}" />
                <div class="comment-item__body">
                  <div class="comment-item__meta">
                    <span class="comment-item__name" data-action="open-pet-profile" data-pet-id="${c.pet_id}">${escapeHtml(c.pet_name)}</span>
                    <span class="comment-gender ${c.pet_gender === 'male' ? 'is-male' : 'is-female'}">${c.pet_gender === 'male' ? '♂' : '♀'}</span>
                    <span class="comment-item__time">${escapeHtml(c.time)}</span>
                    <button type="button" class="comment-item__reply-btn"
                            data-action="start-reply"
                            data-post-id="${post.id}"
                            data-comment-id="${c.id}"
                            data-pet-name="${escapeHtml(c.pet_name)}">回复</button>
                  </div>
                  <p class="comment-item__text">${escapeHtml(c.content)}</p>

                  ${(c.replies && c.replies.length > 0) ? `
                    <div class="comment-replies">
                      ${c.replies.map((r) => `
                        <div class="reply-row">
                          <span class="reply-row__author" data-action="open-pet-profile" data-pet-id="${r.pet_id}">${escapeHtml(r.pet_name)}</span>
                          <span class="reply-row__arrow">回复</span>
                          <span class="reply-row__target">@${escapeHtml(r.reply_to)}</span>：
                          <span class="reply-row__text">${escapeHtml(r.content)}</span>
                          <button type="button" class="comment-item__reply-btn"
                                  data-action="start-reply"
                                  data-post-id="${post.id}"
                                  data-comment-id="${c.id}"
                                  data-pet-name="${escapeHtml(r.pet_name)}">回复</button>
                        </div>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        `}

        <form class="comment-composer" data-form="submit-comment" data-post-id="${post.id}">
          <img src="${escapeHtml(activePet.avatar)}" alt="${escapeHtml(activePet.name)}"
               class="comment-composer__avatar" title="点击可切换出场毛孩子" data-action="open-pet-switcher" />
          <input type="text" name="commentText" class="comment-composer__input"
                 placeholder="${escapeHtml(placeholder)}" autocomplete="off" />
          <button type="submit" class="comment-composer__send">发送</button>
        </form>
      </div>
    `;
  }

  function renderPostCard(post, activePet) {
    const pet = ZYQStore.getPetById(post.pet_id) || activePet;
    const owner = ZYQStore.getUserById(post.user_id);
    const isMine = post.user_id === ZYQStore.state.currentUserId;
    const commentCount = countTotalComments(post);
    const commentsOpen = ZYQStore.state.expandedCommentsPostId === post.id;

    return `
      <article class="zyq-card post-card" data-post-id="${post.id}">
        <!-- 卡片头部：点击头像直达宠物档案页 -->
        <div class="post-card__header">
          <div class="post-card__avatar-wrap" data-action="open-pet-profile" data-pet-id="${pet.id}" title="查看「${escapeHtml(pet.name)}」宠物档案">
            <img src="${escapeHtml(pet.avatar)}" alt="${escapeHtml(pet.name)}" class="post-card__avatar" />
            ${pet.vaccine_verified ? `<span class="avatar-v-dot" title="已通过疫苗认证">✓</span>` : ''}
          </div>

          <div class="post-card__author" data-action="open-pet-profile" data-pet-id="${pet.id}">
            <div class="post-card__name-row">
              <span class="post-card__petname">${escapeHtml(pet.name)}</span>
              ${renderGenderBadge(pet.gender)}
              ${pet.vaccine_verified ? `<span class="zyq-badge zyq-badge--safe">${ZYQIcons.shieldCheck}已打疫苗</span>` : ''}
            </div>
            <div class="post-card__sub-row zyq-muted">
              <span>${escapeHtml(pet.breed)} · ${escapeHtml(pet.ageText)}</span>
              <span class="dot-sep">·</span>
              <span>主理人 @${escapeHtml(owner ? owner.nickname : '宠友')}</span>
              <span class="dot-sep">·</span>
              <span>${escapeHtml(post.created_text)}</span>
            </div>
          </div>

          ${isMine ? `
            <span class="zyq-badge zyq-badge--warm">我的动态</span>
          ` : `
            <button type="button" class="btn-follow ${pet.followed ? 'is-followed' : ''}"
                    data-action="toggle-follow" data-pet-id="${pet.id}">
              ${pet.followed ? '已关注' : '+ 关注'}
            </button>
          `}
        </div>

        <!-- 动态正文与话题标签 -->
        <div class="post-card__content zyq-body">
          ${escapeHtml(post.content)}
          <div class="post-card__topics">
            ${(post.topic_tags || []).map((tag) => `
              <button type="button" class="topic-inline" data-action="select-topic" data-topic="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>
            `).join('')}
          </div>
        </div>

        <!-- 图文九宫格 / 短视频容器 -->
        ${renderMediaBlock(post)}

        <!-- LBS 位置打卡条（点击联动附近地图） -->
        ${post.location_name ? `
          <div class="post-card__lbs-row">
            <button type="button" class="lbs-chip" data-action="jump-nearby-pet" data-pet-id="${pet.id}" title="在附近宠友地图中查看">
              <span class="lbs-chip__icon">${ZYQIcons.pin}</span>
              <span class="lbs-chip__name">${escapeHtml(post.location_name)}</span>
              ${post.distance_text ? `<span class="lbs-chip__dist">距你约 ${escapeHtml(post.distance_text)}</span>` : ''}
            </button>

            ${!isMine ? `
              <button type="button" class="lbs-walk-link" data-action="open-walk-invite" data-pet-id="${pet.id}">
                🐾 约个遛弯
              </button>
            ` : ''}
          </div>
        ` : ''}

        <!-- 底部四维互动栏：点赞、评论（二级回复）、收藏、转发 -->
        <div class="post-card__actions">
          <button type="button" class="action-btn ${post.liked ? 'is-liked' : ''}" data-action="toggle-like" data-post-id="${post.id}">
            ${ZYQIcons.heart(post.liked)}
            <span>${post.like_count}</span>
          </button>

          <button type="button" class="action-btn ${commentsOpen ? 'is-active' : ''}" data-action="toggle-comments" data-post-id="${post.id}">
            ${ZYQIcons.comment}
            <span>${commentCount > 0 ? commentCount : '评论'}</span>
          </button>

          <button type="button" class="action-btn ${post.collected ? 'is-saved' : ''}" data-action="toggle-collect" data-post-id="${post.id}">
            ${ZYQIcons.star(post.collected)}
            <span>${post.collect_count}</span>
          </button>

          <button type="button" class="action-btn" data-action="share-post" data-post-id="${post.id}">
            ${ZYQIcons.share}
            <span>${post.share_count}</span>
          </button>
        </div>

        ${renderCommentDrawer(post, activePet)}
      </article>
    `;
  }

  window.renderHomeView = function () {
    const state = ZYQStore.state;
    const activePet = ZYQStore.getActivePet();
    const myPets = ZYQStore.getMyPets();
    const posts = ZYQStore.getFilteredPosts();
    const topics = ['全部', '遛狗', '日常', '萌宠', '养宠经验', '合肥同城局'];
    const cityLabel = state.locationGranted ? state.currentCity : '热门全城';

    return `
      <div class="screen-view home-view">
        <!-- 顶部导航：城市定位切换 + 关注/推荐/热门 Tab + 全局搜索 -->
        <header class="app-topbar">
          <button type="button" class="city-switch-btn" data-action="open-city-picker" title="切换同城或定位权限">
            <span class="city-switch-btn__pin">${ZYQIcons.pin}</span>
            <span class="city-switch-btn__text">${escapeHtml(cityLabel)}</span>
            ${ZYQIcons.chevronDown}
          </button>

          <nav class="feed-tabs" aria-label="社区信息流切换">
            <button type="button" class="feed-tab ${state.homeFeedTab === 'follow' ? 'is-active' : ''}"
                    data-action="switch-feed-tab" data-feed-tab="follow">关注</button>
            <button type="button" class="feed-tab ${state.homeFeedTab === 'recommend' ? 'is-active' : ''}"
                    data-action="switch-feed-tab" data-feed-tab="recommend">推荐</button>
            <button type="button" class="feed-tab ${state.homeFeedTab === 'hot' ? 'is-active' : ''}"
                    data-action="switch-feed-tab" data-feed-tab="hot">热门</button>
          </nav>

          <button type="button" class="icon-circle-btn ${state.homeSearchOpen ? 'is-active' : ''}"
                  data-action="toggle-home-search" aria-label="全局搜索">
            ${ZYQIcons.search}
          </button>
        </header>

        <!-- 可展开全局搜索栏 -->
        ${state.homeSearchOpen ? `
          <div class="search-drawer">
            <div class="search-box">
              <span class="search-box__icon">${ZYQIcons.search}</span>
              <input type="text" class="search-box__input" data-input="home-search"
                     value="${escapeHtml(state.homeSearchQuery)}"
                     placeholder="搜索宠物品种、天鹅湖约遛、养宠经验..." />
              ${state.homeSearchQuery ? `<button type="button" class="search-box__clear" data-action="clear-home-search">清除</button>` : ''}
            </div>
            <div class="search-hot-tags">
              <span class="zyq-muted">热搜：</span>
              ${['柯基', '天鹅湖', '飞盘', '布偶', '养宠经验'].map((kw) => `
                <button type="button" class="hot-kw-chip" data-action="apply-search-kw" data-kw="${kw}">${kw}</button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- 滚动主体 -->
        <div class="screen-scroll">
          <!-- 双身份架构快捷条：1 主人 N 宠物自由切换出场身份 -->
          <section class="identity-strip">
            <div class="identity-strip__left" data-action="open-pet-switcher">
              <div class="identity-strip__avatars">
                ${myPets.map((p) => `
                  <img src="${escapeHtml(p.avatar)}" alt="${escapeHtml(p.name)}"
                       class="identity-mini-avatar ${p.id === activePet.id ? 'is-current' : ''}" />
                `).join('')}
              </div>
              <div class="identity-strip__info">
                <div class="identity-strip__title">
                  正在以 <strong>${escapeHtml(activePet.name)}</strong>
                  <span class="mini-gender ${activePet.gender === 'male' ? 'is-male' : 'is-female'}">${activePet.gender === 'male' ? '♂' : '♀'}</span>
                  身份逛社区
                </div>
                <div class="zyq-muted">共绑定 ${myPets.length} 只毛孩子 · 发帖/评论/约遛实时同步身份</div>
              </div>
            </div>
            <button type="button" class="identity-switch-pill" data-action="open-pet-switcher">
              ${ZYQIcons.switchPet}
              <span>切换</span>
            </button>
          </section>

          ${!state.locationGranted ? `
            <div class="location-fallback-banner">
              <span>📍 当前未开启同城定位，已为你展示热门城市精选动态</span>
              <button type="button" data-action="grant-location-now">开启同城</button>
            </div>
          ` : ''}

          <!-- 同城活动社群 & 遛宠组队金刚区快捷入口（一键进入模块 4） -->
          <div class="home-portal-grid">
            <button type="button" class="zyq-card home-portal-card" data-action="go-events-portal" data-subtab="activities">
              <div class="home-portal-card__title">🎪 活动社群</div>
              <div class="zyq-muted">骆岗草坪奔跑会 · 合肥金毛群</div>
            </button>
            <button type="button" class="zyq-card home-portal-card" data-action="open-team-detail" data-team-id="wt_swanlake">
              <div class="home-portal-card__title">🚩 遛宠组队 <span class="portal-hot">5/8人</span></div>
              <div class="zyq-muted">周六天鹅湖草坪遛狗局 ›</div>
            </button>
          </div>

          <!-- 话题胶囊筛选横滑栏 -->
          <div class="topic-pills-bar" role="tablist" aria-label="话题筛选">
            ${topics.map((t) => `
              <button type="button"
                      class="topic-pill ${state.homeTopicFilter === t ? 'is-active' : ''}"
                      data-action="select-topic" data-topic="${t}">
                ${t === '全部' ? '✨ 全部动态' : '#' + t}
              </button>
            `).join('')}
          </div>

          <!-- 社区信息流卡片列表 -->
          <div class="feed-list">
            ${posts.length > 0
              ? posts.map((post) => renderPostCard(post, activePet)).join('')
              : `
                <div class="zyq-card empty-state-card">
                  <div class="empty-state-card__emoji">🐾</div>
                  <div class="zyq-title">暂未找到匹配的毛孩子动态</div>
                  <p class="zyq-muted">换个搜索词或切换回「全部动态」看看吧~</p>
                  <button type="button" class="btn-primary-sm" data-action="reset-home-filters">查看全部推荐</button>
                </div>
              `
            }
          </div>
        </div>

        <!-- 右下角悬浮快速发帖气泡（与底部居中爪印键双入口呼应） -->
        <button type="button" class="fab-quick-post" data-action="open-publish" title="发布毛孩子动态">
          <span>✦ 晒毛孩</span>
        </button>
      </div>
    `;
  };
})();
