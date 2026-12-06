/* ==========================================================================
   爪友圈 (PawCircle) — 模块 2：附近宠友 (Nearby Pet Friends)
   覆盖：地图模式（宠物头像大头针）+ 列表模式双向联动、品种/类型筛选（全部/狗狗/猫咪/同城遛弯）、
         距离/活跃排序、疫苗认证过滤、200m–500m 隐私模糊偏移保护、一键「约个遛弯」
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderNearbyMap(pets, activePet, selectedPet) {
    const state = ZYQStore.state;
    const zoom = state.mapZoom || 1;
    const isFullMap = state.nearbyViewMode === 'map';

    return `
      <section class="nearby-map-stage ${isFullMap ? 'is-fullmap' : ''}">
        <!-- 可缩放同城公园底图（还原设计稿暖米色街区 + 草坪绿地 + 天鹅湖水系 + 遛宠路线） -->
        <div class="nearby-map-canvas" style="transform: scale(${zoom});">
          <svg class="map-vector-bg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="400" height="300" fill="#F4EFE8"/>
            <!-- 街区地块 -->
            <rect x="12" y="14" width="95" height="72" rx="10" fill="#ECE6DE"/>
            <rect x="292" y="16" width="94" height="68" rx="10" fill="#ECE6DE"/>
            <rect x="16" y="206" width="102" height="78" rx="10" fill="#ECE6DE"/>
            <rect x="286" y="208" width="98" height="76" rx="10" fill="#ECE6DE"/>

            <!-- 城市公园绿地：天鹅湖草坪 & 绿轴草坪 & 骆岗萌宠区 -->
            <path d="M118 32 C165 18, 252 24, 278 68 C298 102, 286 178, 246 202 C196 226, 128 214, 106 172 C88 138, 92 52, 118 32 Z"
                  fill="#DCECD5"/>
            <ellipse cx="72" cy="198" rx="46" ry="30" fill="#DCECD5"/>
            <ellipse cx="305" cy="186" rx="54" ry="34" fill="#DCECD5"/>

            <!-- 天鹅湖水系 -->
            <path d="M158 96 C186 84, 226 95, 232 122 C238 148, 210 168, 178 162 C148 156, 138 112, 158 96 Z"
                  fill="#BFE3F7"/>

            <!-- 城市主干道路网 -->
            <path d="M0 98 L400 86 M0 202 L400 214 M114 0 L132 300 M276 0 L262 300"
                  stroke="#FFFDF9" stroke-width="9" stroke-linecap="round"/>
            <path d="M36 0 L210 300 M368 18 L195 300"
                  stroke="#FFFDF9" stroke-width="5.5" stroke-linecap="round" opacity="0.85"/>

            <!-- 热门遛狗环湖步道虚线（还原参考图暖橙虚线轨迹） -->
            <path d="M132 74 C168 50, 238 56, 256 98 C270 134, 248 182, 202 188 C152 194, 118 154, 122 112 Z"
                  fill="none" stroke="#FF7A3D" stroke-width="2.4" stroke-dasharray="5 5" opacity="0.78"/>

            <!-- 200m–500m 模糊隐私保护示意圈 -->
            <circle cx="200" cy="150" r="54" fill="rgba(255, 122, 61, 0.06)"
                    stroke="#FF7A3D" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.55"/>

            <!-- 地图地标文字 -->
            <text x="193" y="133" text-anchor="middle" fill="#2E6B8E" font-size="10.5" font-weight="600">合肥·天鹅湖</text>
            <text x="255" y="48" text-anchor="middle" fill="#4A7A4C" font-size="9.5" font-weight="600">绿轴阳光草坪</text>
            <text x="306" y="191" text-anchor="middle" fill="#4A7A4C" font-size="9.5" font-weight="600">骆岗萌宠区</text>
            <text x="72" y="202" text-anchor="middle" fill="#4A7A4C" font-size="9.5" font-weight="600">翡翠湖草坪</text>
          </svg>

          <!-- 我的当前出场毛孩子中心锚点 -->
          <div class="map-me-marker" style="left: 50%; top: 50%;" data-action="open-pet-switcher" title="我的毛孩子位置（已模糊保护）">
            <span class="map-me-marker__pulse"></span>
            <img src="${escapeHtml(activePet.avatar)}" alt="${escapeHtml(activePet.name)}" class="map-me-marker__img" />
            <span class="map-me-marker__tag">我·${escapeHtml(activePet.name)}</span>
          </div>

          <!-- 附近宠友头像大头针（点击双向联动下方列表） -->
          ${pets.map((pet) => {
            const isSelected = selectedPet && selectedPet.id === pet.id;
            const pos = pet.mapPos || { x: 40, y: 40 };
            return `
              <button type="button"
                      class="pet-map-pin ${isSelected ? 'is-selected' : ''} ${pet.gender === 'male' ? 'is-male' : 'is-female'}"
                      style="left: ${pos.x}%; top: ${pos.y}%;"
                      data-action="select-nearby-pet"
                      data-pet-id="${pet.id}"
                      aria-label="${escapeHtml(pet.name)} 约${pet.fuzzyDistanceM}米">
                <div class="pet-map-pin__bubble">
                  <img src="${escapeHtml(pet.avatar)}" alt="${escapeHtml(pet.name)}" />
                  ${pet.isWalkingNow ? `<span class="pin-live-dot" title="正在附近遛弯"></span>` : ''}
                </div>
                <span class="pet-map-pin__pointer"></span>
                <span class="pet-map-pin__dist">~${pet.fuzzyDistanceM}m</span>
              </button>
            `;
          }).join('')}
        </div>

        <!-- 地图悬浮控件：缩放与复位 -->
        <div class="map-floating-tools">
          <button type="button" class="map-tool-btn" data-action="map-zoom-in" title="放大地图">+</button>
          <button type="button" class="map-tool-btn" data-action="map-zoom-out" title="缩小地图">−</button>
          <button type="button" class="map-tool-btn" data-action="map-zoom-reset" title="回到我的位置">${ZYQIcons.locate}</button>
        </div>

        <!-- 地图选中态迷你联动浮卡 -->
        ${selectedPet ? `
          <div class="map-selected-Hud">
            <img src="${escapeHtml(selectedPet.avatar)}" alt="${escapeHtml(selectedPet.name)}"
                 class="map-selected-Hud__avatar" data-action="open-pet-profile" data-pet-id="${selectedPet.id}" />
            <div class="map-selected-Hud__info" data-action="open-pet-profile" data-pet-id="${selectedPet.id}">
              <div class="map-selected-Hud__title">
                <strong>${escapeHtml(selectedPet.name)}</strong>
                <span class="mini-gender ${selectedPet.gender === 'male' ? 'is-male' : 'is-female'}">${selectedPet.gender === 'male' ? '♂' : '♀'}</span>
                ${selectedPet.isWalkingNow ? `<span class="walking-pill">🌿 遛弯中</span>` : ''}
              </div>
              <div class="zyq-muted">约 ${selectedPet.fuzzyDistanceM}m（模糊偏移）· 常去 ${escapeHtml(selectedPet.walkSpot)}</div>
            </div>
            <button type="button" class="btn-walk-sm" data-action="open-walk-invite" data-pet-id="${selectedPet.id}">
              约个遛弯
            </button>
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderNearbyCard(pet, isSelected) {
    const owner = ZYQStore.getUserById(pet.user_id);
    return `
      <article class="zyq-card nearby-card ${isSelected ? 'is-selected' : ''}"
               data-nearby-card-id="${pet.id}"
               data-action="focus-nearby-card"
               data-pet-id="${pet.id}">
        <div class="nearby-card__top">
          <!-- 宠物头像（点击直达宠物档案） -->
          <div class="nearby-card__avatar-wrap" data-action="open-pet-profile" data-pet-id="${pet.id}">
            <img src="${escapeHtml(pet.avatar)}" alt="${escapeHtml(pet.name)}" class="nearby-card__avatar" />
            ${pet.isWalkingNow ? `<span class="nearby-live-pill">遛弯中</span>` : ''}
          </div>

          <!-- 中间核心宠物档案摘要 -->
          <div class="nearby-card__main">
            <div class="nearby-card__title-row">
              <span class="nearby-card__name" data-action="open-pet-profile" data-pet-id="${pet.id}">${escapeHtml(pet.name)}</span>
              ${pet.gender === 'male'
                ? `<span class="zyq-badge zyq-badge--male">♂ 公</span>`
                : `<span class="zyq-badge zyq-badge--female">♀ 母</span>`}
              ${pet.vaccine_verified
                ? `<span class="zyq-badge zyq-badge--safe">${ZYQIcons.shieldCheck}疫苗认证</span>`
                : `<span class="zyq-badge" style="background:#F3F1EE;color:#8C827C;">待上传疫苗本</span>`}
            </div>

            <div class="nearby-card__meta zyq-muted">
              <span>${escapeHtml(pet.breed)} · ${escapeHtml(pet.ageText)}</span>
              <span class="dot-sep">·</span>
              <span>约 ${pet.fuzzyDistanceM}m</span>
              <span class="dot-sep">·</span>
              <span>${pet.activeMinutesAgo}分钟前活跃</span>
            </div>

            <div class="nearby-card__tags">
              ${(pet.tags || []).map((tag) => `<span class="pet-trait-tag">${escapeHtml(tag)}</span>`).join('')}
              ${pet.leash_habit ? `<span class="zyq-badge zyq-badge--male" style="font-weight:500;">自觉牵绳</span>` : ''}
            </div>
          </div>

          <!-- 右侧一键「约个遛弯」快捷主按钮 -->
          <div class="nearby-card__cta">
            <button type="button" class="btn-walk-cta" data-action="open-walk-invite" data-pet-id="${pet.id}">
              约个遛弯
            </button>
            <span class="zyq-muted nearby-card__owner">@${escapeHtml(owner ? owner.nickname : '同城宠友')}</span>
          </div>
        </div>

        <div class="nearby-card__mood">
          <span class="nearby-card__spot">📍 常出没：${escapeHtml(pet.walkSpot)}</span>
          <span class="nearby-card__quote">“${escapeHtml(pet.statusMood)}”</span>
        </div>
      </article>
    `;
  }

  window.renderNearbyView = function () {
    const state = ZYQStore.state;
    const activePet = ZYQStore.getActivePet();
    const pets = ZYQStore.getNearbyPets();
    const selectedPet = pets.find((p) => p.id === state.selectedNearbyPetId) || pets[0] || null;

    const filterTabs = [
      { key: 'all', label: '全部宠友' },
      { key: 'dog', label: '🐶 狗狗' },
      { key: 'cat', label: '🐱 猫咪' },
      { key: 'walking', label: '🌿 同城遛弯' }
    ];

    return `
      <div class="screen-view nearby-view">
        <!-- 顶部栏：标题 + 地图/联动/列表三态切换 -->
        <header class="app-topbar app-topbar--nearby">
          <div class="nearby-header-title">
            <h2 class="zyq-title">附近宠友</h2>
            <span class="nearby-city-sub zyq-muted">${escapeHtml(state.currentCity)}·天鹅湖片区</span>
          </div>

          <div class="view-mode-segmented" role="group" aria-label="地图与列表模式切换">
            <button type="button" class="seg-btn ${state.nearbyViewMode === 'split' ? 'is-active' : ''}"
                    data-action="set-nearby-mode" data-mode="split">联动</button>
            <button type="button" class="seg-btn ${state.nearbyViewMode === 'map' ? 'is-active' : ''}"
                    data-action="set-nearby-mode" data-mode="map">地图</button>
            <button type="button" class="seg-btn ${state.nearbyViewMode === 'list' ? 'is-active' : ''}"
                    data-action="set-nearby-mode" data-mode="list">列表</button>
          </div>
        </header>

        <!-- PRD 强制隐私保护提示条：坐标随机偏移 200m–500m -->
        <div class="privacy-guard-bar">
          <span class="privacy-guard-bar__icon">${ZYQIcons.shieldCheck}</span>
          <span>隐私保护已开启：地图坐标均已模糊偏移 <strong>200m–500m</strong>，不暴露精确门牌</span>
        </div>

        <!-- 品种/状态筛选胶囊 + 距离排序栏 -->
        <div class="nearby-filter-wrap">
          <div class="nearby-species-tabs">
            ${filterTabs.map((item) => `
              <button type="button"
                      class="species-pill ${state.nearbySpeciesFilter === item.key ? 'is-active' : ''}"
                      data-action="set-species-filter" data-species="${item.key}">
                ${item.label}
              </button>
            `).join('')}
          </div>

          <div class="nearby-sort-row">
            <div class="sort-links">
              <button type="button" class="sort-link ${state.nearbySortBy === 'distance' ? 'is-active' : ''}"
                      data-action="set-nearby-sort" data-sort="distance">按距离排序</button>
              <span class="dot-sep">|</span>
              <button type="button" class="sort-link ${state.nearbySortBy === 'active' ? 'is-active' : ''}"
                      data-action="set-nearby-sort" data-sort="active">按最近活跃</button>
            </div>

            <label class="vaccine-filter-toggle">
              <input type="checkbox" data-change="toggle-vaccine-only" ${state.nearbyVaccineOnly ? 'checked' : ''} />
              <span>仅看已打疫苗</span>
            </label>
          </div>
        </div>

        <!-- 主体区域：地图大头针 + 联动列表 -->
        <div class="nearby-body nearby-body--${state.nearbyViewMode}">
          ${state.nearbyViewMode !== 'list' ? renderNearbyMap(pets, activePet, selectedPet) : ''}

          ${state.nearbyViewMode !== 'map' ? `
            <div class="nearby-list-scroll" data-role="nearby-list-container">
              <div class="nearby-list-header">
                <span>发现附近 <strong>${pets.length}</strong> 位毛孩子玩伴</span>
                <span class="zyq-muted">点击大头针与卡片双向联动</span>
              </div>
              ${pets.length > 0
                ? pets.map((pet) => renderNearbyCard(pet, selectedPet && selectedPet.id === pet.id)).join('')
                : `
                  <div class="zyq-card empty-state-card">
                    <div class="empty-state-card__emoji">🐕</div>
                    <div class="zyq-title">附近暂无符合筛选的毛孩子</div>
                    <p class="zyq-muted">试试切换为「全部宠友」或放宽筛选条件吧</p>
                    <button type="button" class="btn-primary-sm" data-action="reset-nearby-filters">重置筛选</button>
                  </div>
                `
              }
            </div>
          ` : ''}
        </div>
      </div>
    `;
  };
})();
