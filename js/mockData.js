/* ==========================================================================
   爪友圈 (PawCircle) — 全量核心数据模型与状态仓库（第一批 + 第二批全模块）
   字段严格对齐 PRD 2.3：users / pets / posts / walk_teams / messages
   并完整支撑：同城活动、兴趣小组、遛宠组队路线、IM私聊/群聊、遛宠记录、相亲卡、举报/拉黑/注销
   ========================================================================== */

(function () {
  const SVG_AVATARS = {
    ownerMe: 'data:image/svg+xml;utf8,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="#FFE4CC"/><circle cx="60" cy="48" r="22" fill="#FFD3B6"/><path d="M36 46C36 28 84 28 84 46C84 38 74 33 60 33C46 33 36 38 36 46Z" fill="#4A3731"/><path d="M26 110C30 82 44 74 60 74C76 74 90 82 94 110Z" fill="#FF7A3D"/><circle cx="53" cy="49" r="2.3" fill="#2C2623"/><circle cx="67" cy="49" r="2.3" fill="#2C2623"/><path d="M55 56Q60 60 65 56" stroke="#C85A32" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`
    )
  };

  window.ZYQStore = {
    /* 当前全局 UI 状态 */
    state: {
      /* 舞台模式：
         'quad'   -> 第二批四屏全景画板（还原设计稿：活动社群 + 消息 + 我的 + 遛宠组队）
         'dual'   -> 第一批双屏同览（首页社区 + 附近宠友）
         'single' -> 单机全模块流转 */
      layoutMode: window.innerWidth >= 1240 ? 'quad' : (window.innerWidth >= 920 ? 'dual' : 'single'),
      activeTab: 'events',            // 'home' | 'nearby' | 'events' | 'teamDetail' | 'messages' | 'chatRoom' | 'profile'
      currentCity: '合肥',
      locationGranted: true,
      currentUserId: 'u_me',
      activePetId: 'pet_qixi',

      /* 模块 1：首页社区状态 */
      homeFeedTab: 'recommend',
      homeTopicFilter: '全部',
      homeSearchOpen: false,
      homeSearchQuery: '',
      expandedCommentsPostId: 'post_1',
      replyingTo: null,
      playingVideoPostId: null,

      /* 模块 2：附近宠友状态 */
      nearbyViewMode: 'split',
      nearbySpeciesFilter: 'all',
      nearbySortBy: 'distance',
      nearbyVaccineOnly: false,
      selectedNearbyPetId: 'pet_lucky',
      mapZoom: 1,

      /* 模块 4：活动社群 & 遛宠组队状态 */
      eventsSubTab: 'activities',     // 'activities' 同城活动 | 'groups' 兴趣小组 | 'teams' 遛宠组队
      eventsSearchQuery: '',
      activeWalkTeamId: 'wt_swanlake',

      /* 模块 5：消息中心 & IM 私聊状态 */
      activeNotifCategory: null,      // 'likes' | 'follows' | 'comments' | 'walks' | null
      activeConversationId: 'conv_qixi_friend',
      wxSubscribeEnabled: true,
      appPushEnabled: true,

      /* 模块 7：我的与设置子面板状态 */
      profileSubPage: null,           // null | 'myActivities' | 'walkRecords' | 'datingCard' | 'settings'
      datingPosterTheme: 'warm',      // 'warm' | 'meadow' | 'blossom'
      datingPosterPetId: 'pet_qixi',
      datingPosterSlogan: '两岁阳光金毛弟弟，狂犬+联苗齐全，会接飞盘不护食，想找周末一起去草坪奔跑的好朋友！',
      privacyStrangerWalk: true,
      privacyShowVaccine: true,
      accountDeletedDemo: false,

      /* 全局弹窗与抽屉 */
      activeModal: null,
      modalPayload: null
    },

    cities: [
      { name: '合肥', district: '政务区·天鹅湖', activePets: 1286, hotPark: '天鹅湖公园南草坪' },
      { name: '杭州', district: '西湖区·太子湾', activePets: 2410, hotPark: '城西银泰萌宠草坪' },
      { name: '上海', district: '徐汇区·西岸', activePets: 4820, hotPark: '徐汇滨江滑板公园萌宠区' },
      { name: '成都', district: '高新区·锦城湖', activePets: 3690, hotPark: '锦城湖4号湖区大草坪' }
    ],

    /* 1. users 表 */
    users: [
      { id: 'u_me', openid: 'wx_987654321', phone: '138****6688', nickname: '爱宠主人', displayId: '987654321', avatar: SVG_AVATARS.ownerMe, city: '合肥', following: 42, followers: 186, likesReceived: '1.2k', created_at: '2026-05-10' },
      { id: 'u_lucky', openid: 'wx_102', phone: '139****1120', nickname: '阿泽在遛弯', avatar: SVG_AVATARS.ownerMe, city: '合肥', following: 65, followers: 328, likesReceived: '2.1k', created_at: '2026-06-02' },
      { id: 'u_naicha', openid: 'wx_103', phone: '150****3391', nickname: '林小鹿', avatar: SVG_AVATARS.ownerMe, city: '合肥', following: 88, followers: 512, likesReceived: '4.3k', created_at: '2026-04-18' },
      { id: 'u_oreo', openid: 'wx_104', phone: '186****7742', nickname: '飞盘老周', avatar: SVG_AVATARS.ownerMe, city: '合肥', following: 51, followers: 690, likesReceived: '5.8k', created_at: '2026-03-21' },
      { id: 'u_tuanzi', openid: 'wx_105', phone: '137****9018', nickname: '甜桃妈妈', avatar: SVG_AVATARS.ownerMe, city: '合肥', following: 120, followers: 430, likesReceived: '3.1k', created_at: '2026-07-12' },
      { id: 'u_paofu', openid: 'wx_106', phone: '159****4501', nickname: '苏苏养猫记', avatar: SVG_AVATARS.ownerMe, city: '合肥', following: 74, followers: 910, likesReceived: '8.2k', created_at: '2026-02-14' }
    ],

    /* 2. pets 表 */
    pets: [
      {
        id: 'pet_qixi',
        user_id: 'u_me',
        name: '七喜',
        species: 'dog',
        breed: '金毛犬',
        gender: 'male',
        ageText: '2岁',
        birthday: '2024-10-15',
        tags: ['社牛本牛', '飞盘十级', '温顺亲人'],
        vaccine_verified: true,
        neutered: true,
        leash_habit: true,
        avatar: './assets/images/golden_park.jpg',
        is_default: true,
        bio: '看到草坪和网球就走不动道的阳光大金毛，最喜欢交新朋友！',
        album: ['./assets/images/golden_park.jpg', './assets/images/lawn_event.jpg']
      },
      {
        id: 'pet_nuomi',
        user_id: 'u_me',
        name: '糯米',
        species: 'cat',
        breed: '海双布偶猫',
        gender: 'female',
        ageText: '1岁半',
        birthday: '2025-05-20',
        tags: ['慢热甜妹', '冻干脑袋', '窗台观察员'],
        vaccine_verified: true,
        neutered: true,
        leash_habit: true,
        avatar: './assets/images/ragdoll_sun.jpg',
        is_default: false,
        bio: '在家是粘人精小公主，好天气会坐宠物推车去绿轴晒太阳~',
        album: ['./assets/images/ragdoll_sun.jpg', './assets/images/british_cat.jpg']
      },
      {
        id: 'pet_lucky',
        user_id: 'u_lucky',
        name: '柯基Lucky',
        species: 'dog',
        breed: '威尔士柯基',
        gender: 'male',
        ageText: '1岁8个月',
        birthday: '2025-03-18',
        tags: ['电动肥臀', '脾气超好', '随行牵绳'],
        vaccine_verified: true,
        neutered: true,
        leash_habit: true,
        avatar: './assets/images/corgi_walk.jpg',
        is_default: true,
        followed: true,
        city: '合肥',
        fuzzyDistanceM: 280,
        activeMinutesAgo: 3,
        isWalkingNow: true,
        walkSpot: '天鹅湖公园南草坪',
        statusMood: '正在南草坪追泡泡，求同体型修狗偶遇一起放电！',
        mapPos: { x: 38, y: 42 },
        bio: '底盘超稳的小短腿，对所有狗狗都超友好，从不护食护玩具~',
        album: ['./assets/images/corgi_walk.jpg', './assets/images/puppy_party.jpg']
      },
      {
        id: 'pet_naicha',
        user_id: 'u_naicha',
        name: '猫咪奶茶',
        species: 'cat',
        breed: '金渐层英短',
        gender: 'female',
        ageText: '2岁',
        birthday: '2024-11-08',
        tags: ['圆脸大眼', '好奇宝宝', '可推车出门'],
        vaccine_verified: true,
        neutered: true,
        leash_habit: true,
        avatar: './assets/images/british_cat.jpg',
        is_default: true,
        followed: true,
        city: '合肥',
        fuzzyDistanceM: 350,
        activeMinutesAgo: 12,
        isWalkingNow: false,
        walkSpot: '绿轴公园木栈道',
        statusMood: '周末天气好会坐宠物推车去绿轴晒太阳，欢迎猫友贴贴~',
        mapPos: { x: 66, y: 31 },
        bio: '十斤半的实心小金猪，给点猫条就能摸肚皮。',
        album: ['./assets/images/british_cat.jpg', './assets/images/ragdoll_sun.jpg']
      },
      {
        id: 'pet_oreo',
        user_id: 'u_oreo',
        name: '奥利奥',
        species: 'dog',
        breed: '边境牧羊犬',
        gender: 'male',
        ageText: '3岁',
        birthday: '2023-09-12',
        tags: ['飞盘搭子', '智商在线', '精力旺盛'],
        vaccine_verified: true,
        neutered: true,
        leash_habit: true,
        avatar: './assets/images/border_collie.jpg',
        is_default: true,
        followed: false,
        city: '合肥',
        fuzzyDistanceM: 430,
        activeMinutesAgo: 6,
        isWalkingNow: true,
        walkSpot: '骆岗中央公园萌宠区',
        statusMood: '带了3个软飞盘！有没有金毛/边牧/拉布拉多一起跑圈？',
        mapPos: { x: 73, y: 63 },
        bio: '接飞盘命中率 95%，会握手转圈装死，寻找耐跑型玩伴！',
        album: ['./assets/images/border_collie.jpg', './assets/images/golden_park.jpg']
      },
      {
        id: 'pet_tuanzi',
        user_id: 'u_tuanzi',
        name: '棉花糖团子',
        species: 'dog',
        breed: '比熊犬',
        gender: 'female',
        ageText: '1岁2个月',
        birthday: '2025-09-25',
        tags: ['小型犬友好', '粘人小甜豆', '已打全苗'],
        vaccine_verified: true,
        neutered: false,
        leash_habit: true,
        avatar: './assets/images/puppy_party.jpg',
        is_default: true,
        followed: false,
        city: '合肥',
        fuzzyDistanceM: 490,
        activeMinutesAgo: 19,
        isWalkingNow: true,
        walkSpot: '翡翠湖迎宾草坪',
        statusMood: '刚洗完澡香喷喷的，想找温柔的小型犬妹妹交朋友~',
        mapPos: { x: 24, y: 68 },
        bio: '移动的白色棉花糖，胆子一点点大起来啦！',
        album: ['./assets/images/puppy_party.jpg', './assets/images/indoor_party.jpg']
      },
      {
        id: 'pet_paofu',
        user_id: 'u_paofu',
        name: '芝士泡芙',
        species: 'cat',
        breed: '布偶猫',
        gender: 'female',
        ageText: '2岁4个月',
        birthday: '2024-08-03',
        tags: ['仙女喵', '爱梳毛', '安静乖巧'],
        vaccine_verified: false,
        neutered: true,
        leash_habit: true,
        avatar: './assets/images/ragdoll_sun.jpg',
        is_default: true,
        followed: false,
        city: '合肥',
        fuzzyDistanceM: 640,
        activeMinutesAgo: 42,
        isWalkingNow: false,
        walkSpot: '天鹅湖万象城宠物友好街区',
        statusMood: '求推荐同城靠谱洗护店，顺便交个同小区猫友互助喂猫~',
        mapPos: { x: 53, y: 74 },
        bio: '湛蓝大眼睛的长毛甜妹，对逗猫棒毫无抵抗力。',
        album: ['./assets/images/ragdoll_sun.jpg']
      }
    ],

    /* 3. posts 表（首页社区动态流） */
    posts: [
      {
        id: 'post_1',
        user_id: 'u_lucky',
        pet_id: 'pet_lucky',
        city: '合肥',
        feedScope: ['recommend', 'follow', 'hot'],
        content: '今天合肥的阳光也太舒服啦☀️ 带 Lucky 来天鹅湖大草坪狂奔了四十分钟，偶遇了两只超有礼貌的大金毛！周末下午准备再组个小型狗狗奔跑局，全程牵绳+备好拾便袋，附近毛孩子一起来玩呀🐾',
        media_type: 'images',
        media_urls: ['./assets/images/corgi_walk.jpg', './assets/images/golden_park.jpg'],
        topic_tags: ['遛狗', '日常', '合肥同城局'],
        location_name: '合肥·天鹅湖公园南草坪',
        distance_text: '280m',
        lat: 31.816,
        lng: 117.223,
        like_count: 128,
        liked: true,
        collect_count: 36,
        collected: false,
        share_count: 14,
        created_text: '18分钟前',
        status: 'approved',
        comments: [
          {
            id: 'c_101',
            pet_id: 'pet_qixi',
            pet_name: '七喜',
            pet_gender: 'male',
            pet_avatar: './assets/images/golden_park.jpg',
            content: '哈哈刚才接飞盘那只金毛就是本汪！周六下午老地方不见不散呀🎾',
            time: '12分钟前',
            replies: [
              {
                id: 'r_201',
                pet_id: 'pet_lucky',
                pet_name: '柯基Lucky',
                pet_gender: 'male',
                reply_to: '七喜',
                content: '哇原来是七喜哥哥！你接飞盘太帅啦，周六带小零食分你吃~',
                time: '9分钟前'
              }
            ]
          },
          {
            id: 'c_102',
            pet_id: 'pet_tuanzi',
            pet_name: '棉花糖团子',
            pet_gender: 'female',
            pet_avatar: './assets/images/puppy_party.jpg',
            content: '草坪干不干净呀？一岁小比熊能报名跟哥哥姐姐一起玩嘛~',
            time: '5分钟前',
            replies: []
          }
        ]
      },
      {
        id: 'post_2',
        user_id: 'u_oreo',
        pet_id: 'pet_oreo',
        city: '合肥',
        feedScope: ['recommend', 'hot'],
        content: '【35秒训犬干货】很多宠友问奥利奥怎么练出“草坪远距离一叫就回”和定格接盘的！其实只要掌握响片奖励节奏 + 10米长绳过渡，两周就能稳稳唤回，再也不怕撒手没啦👇',
        media_type: 'video',
        video_duration: '00:35',
        media_urls: ['./assets/images/border_collie.jpg'],
        topic_tags: ['养宠经验', '萌宠', '遛狗'],
        location_name: '合肥·骆岗中央公园萌宠乐园',
        distance_text: '430m',
        lat: 31.768,
        lng: 117.302,
        like_count: 342,
        liked: false,
        collect_count: 189,
        collected: true,
        share_count: 56,
        created_text: '1小时前',
        status: 'approved',
        comments: [
          {
            id: 'c_103',
            pet_id: 'pet_lucky',
            pet_name: '柯基Lucky',
            pet_gender: 'male',
            pet_avatar: './assets/images/corgi_walk.jpg',
            content: '马住！我家小短腿一看到蝴蝶就耳朵失灵，今晚就拿小肉干练起来😂',
            time: '38分钟前',
            replies: []
          }
        ]
      },
      {
        id: 'post_3',
        user_id: 'u_naicha',
        pet_id: 'pet_naicha',
        city: '合肥',
        feedScope: ['recommend', 'follow'],
        content: '午后三点的奶油色阳光洒在飘窗上，奶茶揣着小手手打呼噜的声音真的太治愈了🧡 顺便问问同城猫友，换季掉毛期你们给主子吃哪款鱼油呀？',
        media_type: 'images',
        media_urls: ['./assets/images/british_cat.jpg', './assets/images/ragdoll_sun.jpg'],
        topic_tags: ['萌宠', '日常', '养宠经验'],
        location_name: '合肥·绿轴公园西侧社区',
        distance_text: '350m',
        lat: 31.812,
        lng: 117.229,
        like_count: 96,
        liked: false,
        collect_count: 27,
        collected: false,
        share_count: 8,
        created_text: '2小时前',
        status: 'approved',
        comments: []
      }
    ],

    /* 4. walk_teams 表（兼容 type='event' 同城活动 与 type='walk' 遛宠组队，对齐 PRD 2.3） */
    walk_teams: [
      /* --- 同城活动 (type: 'event') 还原设计稿第1屏 --- */
      {
        id: 'ev_luogang_run',
        creator_id: 'u_oreo',
        organizerRole: '官方联办',
        title: '周末大草坪狂欢！狗狗奔跑会',
        type: 'event',
        city: '合肥',
        location_name: '合肥·骆岗公园',
        detail_address: '骆岗中央公园锦绣草坪东区（专属围栏草坪）',
        lat: 31.768,
        lng: 117.302,
        start_time: '周六 14:00',
        current_members: 24,
        max_members: 50,
        cover_url: './assets/images/lawn_event.jpg',
        event_tags: [
          { label: '周末遛狗', style: 'warm' },
          { label: '免费报名', style: 'safe' }
        ],
        safety_tags: ['需牵绳', '已打疫苗', '禁发情期'],
        joined: false,
        joinedPetId: null,
        desc: '5000㎡ 阳光围栏草坪开放日！现场设趣味跨栏、定格召回赛与宠物鲜食试吃台，凭疫苗本入场领伴手礼。',
        status: 'recruiting'
      },
      {
        id: 'ev_indoor_small',
        creator_id: 'u_tuanzi',
        organizerRole: '宠友主理',
        title: '室内小型犬聚会',
        type: 'event',
        city: '合肥',
        location_name: '合肥·天鹅湖万象汇爪爪客厅',
        detail_address: '政务区潜山路万象汇 L1 宠物友好花园馆',
        lat: 31.815,
        lng: 117.226,
        start_time: '周日 15:00',
        current_members: 14,
        max_members: 20,
        cover_url: './assets/images/indoor_party.jpg',
        event_tags: [
          { label: '室内派对', style: 'warm' },
          { label: '免费', style: 'safe' }
        ],
        safety_tags: ['肩高<35cm', '已打疫苗', '穿生理裤'],
        joined: true,
        joinedPetId: 'pet_qixi',
        desc: '专为比熊、泰迪、博美、马尔济斯、柯基幼犬准备的恒温社交局，社恐小狗也能安心交朋友~',
        status: 'recruiting'
      },
      {
        id: 'ev_cat_salon',
        creator_id: 'u_naicha',
        organizerRole: '达人商家',
        title: '同城喵星人梳毛交流 & 冻干盲盒局',
        type: 'event',
        city: '合肥',
        location_name: '合肥·绿轴公园日落咖啡馆',
        detail_address: '绿轴公园西门外摆阳光玻璃房',
        lat: 31.812,
        lng: 117.229,
        start_time: '周日 16:30',
        current_members: 11,
        max_members: 18,
        cover_url: './assets/images/ragdoll_sun.jpg',
        event_tags: [
          { label: '猫咪专场', style: 'female' },
          { label: '免费报名', style: 'safe' }
        ],
        safety_tags: ['航空箱/推车', '已打疫苗', '应激评估'],
        joined: false,
        joinedPetId: null,
        desc: '可带性格稳定的猫咪推车出席，也可铲屎官单人来互换主子闲置罐头冻干，资深美容师现场教开结梳毛！',
        status: 'recruiting'
      },

      /* --- 遛宠组队 (type: 'walk') 还原设计稿第4屏与 UX 流程 3 --- */
      {
        id: 'wt_swanlake',
        creator_id: 'u_lucky',
        captainPetId: 'pet_lucky',
        title: '周六下午天鹅湖草坪遛狗局',
        type: 'walk',
        city: '合肥',
        parkName: '合肥天鹅湖',
        location_name: '天鹅湖公园南草坪',
        lat: 31.816,
        lng: 117.223,
        start_time: '12月12日 周六 15:00',
        max_members: 8,
        memberPetIds: ['pet_lucky', 'pet_naicha', 'pet_oreo', 'pet_tuanzi', 'pet_paofu'], // 5/8人
        safety_tags: ['需牵绳', '已打疫苗', '禁发情期'],
        routeDistanceKm: '2.6 km 环湖草坪线',
        routeWaypoints: [
          { x: 26, y: 24, label: '集合草坪' },
          { x: 75, y: 26, label: '阳光树林' },
          { x: 64, y: 74, label: '饮水补给点' },
          { x: 23, y: 63, label: '亲水栈道' }
        ],
        joinState: 'none', // 'none' | 'pending' | 'approved'
        conversationId: 'conv_team_swanlake',
        note: '先在南草坪自由嗅闻社交20分钟，再沿着树荫步道慢走半圈天鹅湖，队长备了折叠水碗和免洗泡沫！',
        status: 'open'
      },
      {
        id: 'wt_luogang_frisbee',
        creator_id: 'u_oreo',
        captainPetId: 'pet_oreo',
        title: '周日傍晚骆岗公园中大型犬飞盘队',
        type: 'walk',
        city: '合肥',
        parkName: '合肥骆岗公园',
        location_name: '骆岗中央公园萌宠专属草坪',
        lat: 31.768,
        lng: 117.302,
        start_time: '12月13日 周日 17:00',
        max_members: 6,
        memberPetIds: ['pet_oreo', 'pet_qixi', 'pet_lucky'],
        safety_tags: ['需牵绳', '已打疫苗', '禁发情期'],
        routeDistanceKm: '3.2 km 大草坪折返线',
        routeWaypoints: [
          { x: 22, y: 30, label: '北门草坪' },
          { x: 72, y: 24, label: '飞盘投掷区' },
          { x: 70, y: 72, label: '林荫休息亭' },
          { x: 28, y: 68, label: '宠物饮水台' }
        ],
        joinState: 'approved',
        conversationId: 'conv_team_luogang',
        note: '适合金毛、边牧、拉布拉多、柯基等精力旺盛选手，一起接软飞盘放电！',
        status: 'open'
      }
    ],

    /* 兴趣小组（PRD 明确举例：“合肥金毛群”等按品种/区域划分） */
    interestGroups: [
      {
        id: 'grp_golden',
        name: '合肥金毛微笑天使群',
        regionTag: '合肥同城 · 品种群',
        membersCount: 386,
        todayPosts: 42,
        avatar: './assets/images/golden_park.jpg',
        joined: true,
        conversationId: 'conv_grp_golden',
        hotTopic: '大家冬季带金毛游泳去哪家恒温泳池烘干最干净？'
      },
      {
        id: 'grp_corgi',
        name: '天鹅湖柯基小短腿联盟',
        regionTag: '政务区 · 品种群',
        membersCount: 264,
        todayPosts: 29,
        avatar: './assets/images/corgi_walk.jpg',
        joined: false,
        conversationId: 'conv_grp_corgi',
        hotTopic: '周五晚 7 点半绿轴草坪夜光项圈局接龙啦！'
      },
      {
        id: 'grp_cat',
        name: '合肥喵星人科学喂养 & 互助社',
        regionTag: '合肥同城 · 猫咪群',
        membersCount: 519,
        todayPosts: 68,
        avatar: './assets/images/british_cat.jpg',
        joined: true,
        conversationId: 'conv_grp_cat',
        hotTopic: '节假日同小区上门喂猫实名互助登记表已更新~'
      },
      {
        id: 'grp_small',
        name: '比熊泰迪棉花糖洗护种草群',
        regionTag: '合肥同城 · 小型犬',
        membersCount: 198,
        todayPosts: 18,
        avatar: './assets/images/indoor_party.jpg',
        joined: false,
        conversationId: 'conv_grp_small',
        hotTopic: '测评了5位合肥手剪圆头超甜的美容师姐姐！'
      }
    ],

    /* 5. messages 与 IM 会话系统（还原设计稿第2屏 + 支持文字/图片/位置/约遛卡片接受或婉拒） */
    notificationBuckets: {
      likes: [
        { id: 'nl_1', petName: '柯基Lucky', avatar: './assets/images/corgi_walk.jpg', action: '赞了「七喜」的草坪接飞盘照片', time: '10分钟前', unread: true },
        { id: 'nl_2', petName: '棉花糖团子', avatar: './assets/images/puppy_party.jpg', action: '收藏了你的养宠经验动态', time: '1小时前', unread: false }
      ],
      follows: [
        { id: 'nf_1', petId: 'pet_oreo', petName: '奥利奥', breed: '边境牧羊犬 · 3岁', avatar: './assets/images/border_collie.jpg', time: '25分钟前', unread: true },
        { id: 'nf_2', petId: 'pet_tuanzi', petName: '棉花糖团子', breed: '比熊犬 · 1岁2个月', avatar: './assets/images/puppy_party.jpg', time: '昨天', unread: false }
      ],
      comments: [
        { id: 'nc_1', petName: '柯基Lucky', avatar: './assets/images/corgi_walk.jpg', content: '回复 @七喜：周六带小零食分你吃~', time: '9分钟前', unread: true }
      ]
    },

    conversations: [
      {
        id: 'conv_qixi_friend',
        isGroup: false,
        targetPetId: 'pet_oreo',
        targetUserId: 'u_oreo',
        title: '金毛搭子·奥利奥',
        gender: 'male',
        avatar: './assets/images/golden_park.jpg',
        unreadCount: 1,
        updatedText: '2小时前',
        scheduleBanner: '📅 已约好：周六 14:00 合肥·骆岗公园草坪见',
        messages: [
          {
            id: 'im_1',
            sender: 'them',
            msg_type: 'walk_invite',
            walkTime: '周六 14:00',
            walkLocation: '合肥·骆岗公园锦绣草坪',
            note: '七喜哥哥！周六下午骆岗大草坪奔跑会一起组队出发呀？',
            inviteStatus: 'pending', // 可在 IM 或约遛通知中直接点击「接受 / 婉拒」
            created_at: '14:18'
          },
          {
            id: 'im_2',
            sender: 'them',
            msg_type: 'text',
            content: '哈哈好呀，周末骆岗公园见！',
            created_at: '2小时前'
          }
        ]
      },
      {
        id: 'conv_naicha',
        isGroup: false,
        targetPetId: 'pet_naicha',
        targetUserId: 'u_naicha',
        title: '猫咪奶茶',
        gender: 'female',
        avatar: './assets/images/british_cat.jpg',
        unreadCount: 0,
        updatedText: '昨天',
        scheduleBanner: '',
        messages: [
          {
            id: 'im_3',
            sender: 'me',
            myPetName: '糯米',
            msg_type: 'text',
            content: '奶茶毛色也太油亮了吧！平时主食冻干喂哪一款呀？',
            created_at: '昨天 16:10'
          },
          {
            id: 'im_4',
            sender: 'them',
            msg_type: 'text',
            content: '它平时吃这个牌子的猫粮吗？我们可以周末带猫条在绿轴换着试吃~',
            created_at: '昨天 16:24'
          }
        ]
      },
      {
        id: 'conv_lucky',
        isGroup: false,
        targetPetId: 'pet_lucky',
        targetUserId: 'u_lucky',
        title: '柯基Lucky',
        gender: 'male',
        avatar: './assets/images/corgi_walk.jpg',
        unreadCount: 0,
        updatedText: '星期四',
        scheduleBanner: '📅 已达成约遛：天鹅湖公园南草坪',
        messages: [
          {
            id: 'im_5',
            sender: 'them',
            msg_type: 'location',
            locationName: '合肥·天鹅湖公园南草坪东侧树荫',
            distance: '距你约 280m',
            created_at: '星期四 17:20'
          },
          {
            id: 'im_6',
            sender: 'them',
            msg_type: 'text',
            content: '收到，等下见！',
            created_at: '星期四 17:22'
          }
        ]
      },
      {
        id: 'conv_team_swanlake',
        isGroup: true,
        teamId: 'wt_swanlake',
        title: '🚩 天鹅湖周六遛狗局 (5/8)',
        avatar: './assets/images/corgi_walk.jpg',
        unreadCount: 0,
        updatedText: '刚刚',
        scheduleBanner: '📍 集合点：12月12日 周六 15:00 天鹅湖公园南草坪',
        messages: [
          {
            id: 'im_g1',
            sender: 'them',
            senderName: '队长·柯基Lucky',
            msg_type: 'text',
            content: '欢迎各位毛孩子家长！周六下午气温 16℃ 大晴天，记得系好牵引绳带好水碗哦🐾',
            created_at: '10:30'
          }
        ]
      }
    ],

    /* 遛宠足迹历史记录（支撑「我的 → 遛宠记录」） */
    walkRecords: [
      { id: 'wr_1', date: '今天 08:15', petName: '七喜', park: '天鹅湖公园环湖步道', distanceKm: 3.4, durationMin: 48, buddies: ['柯基Lucky'] },
      { id: 'wr_2', date: '12月04日 17:40', petName: '七喜', park: '绿轴公园阳光大草坪', distanceKm: 2.8, durationMin: 40, buddies: ['奥利奥', '棉花糖团子'] },
      { id: 'wr_3', date: '12月02日 15:20', petName: '糯米', park: '绿轴木栈道（宠物推车晒太阳）', distanceKm: 1.5, durationMin: 35, buddies: ['猫咪奶茶'] }
    ],

    /* 合规安全中心：黑名单与举报记录（支撑 PRD 模块 7 硬性审核要求） */
    blacklist: [
      { userId: 'u_spam_demo', nickname: '宠物粮低价批发号', petName: '广告号示例', reason: '频繁发送营销广告', blockedAt: '2026-11-28' }
    ],
    reports: [],

    /* 同城热门约遛公园推荐点 */
    parks: [
      { id: 'park_1', name: '天鹅湖公园南草坪', tag: '视野开阔 · 饮水点近', distance: '320m' },
      { id: 'park_2', name: '绿轴公园阳光大草坪', tag: '树荫充足 · 适合中小犬', distance: '540m' },
      { id: 'park_3', name: '骆岗中央公园萌宠乐园', tag: '专属围栏 · 飞盘圣地', distance: '1.8km' },
      { id: 'park_4', name: '翡翠湖迎宾草坪', tag: '环湖步道 · 傍晚凉爽', distance: '2.4km' }
    ],

    /* ---------------- 辅助查询与计算方法 ---------------- */
    isBlockedUser(userId) {
      return this.blacklist.some((b) => b.userId === userId);
    },

    getMyPets() {
      return this.pets.filter((p) => p.user_id === this.state.currentUserId);
    },

    getActivePet() {
      return this.pets.find((p) => p.id === this.state.activePetId) || this.getMyPets()[0];
    },

    getPetById(petId) {
      return this.pets.find((p) => p.id === petId);
    },

    getUserById(userId) {
      return this.users.find((u) => u.id === userId);
    },

    getPendingWalkInvites() {
      const list = [];
      this.conversations.forEach((conv) => {
        if (this.isBlockedUser(conv.targetUserId)) return;
        conv.messages.forEach((m) => {
          if (m.msg_type === 'walk_invite') {
            list.push({
              convId: conv.id,
              convTitle: conv.title,
              convAvatar: conv.avatar,
              gender: conv.gender,
              ...m
            });
          }
        });
      });
      return list;
    },

    getUnreadCount() {
      let count = 0;
      this.conversations.forEach((c) => {
        if (!this.isBlockedUser(c.targetUserId)) count += (c.unreadCount || 0);
      });
      Object.values(this.notificationBuckets).forEach((arr) => {
        arr.forEach((item) => { if (item.unread) count += 1; });
      });
      return count;
    },

    getVisibleConversations() {
      return this.conversations.filter((c) => !this.isBlockedUser(c.targetUserId));
    },

    getConversationById(convId) {
      return this.conversations.find((c) => c.id === convId) || this.getVisibleConversations()[0];
    },

    getEventsList() {
      const q = (this.state.eventsSearchQuery || '').trim().toLowerCase();
      return this.walk_teams
        .filter((item) => item.type === 'event')
        .filter((item) => !q || (item.title + item.location_name + item.desc).toLowerCase().includes(q));
    },

    getWalkTeamsList() {
      const q = (this.state.eventsSearchQuery || '').trim().toLowerCase();
      return this.walk_teams
        .filter((item) => item.type === 'walk')
        .filter((item) => !q || (item.title + item.location_name + item.parkName).toLowerCase().includes(q));
    },

    getActiveWalkTeam() {
      return this.walk_teams.find((t) => t.id === this.state.activeWalkTeamId && t.type === 'walk')
        || this.getWalkTeamsList()[0];
    },

    getNearbyPets() {
      return this.pets
        .filter((p) => p.user_id !== this.state.currentUserId && p.fuzzyDistanceM && !this.isBlockedUser(p.user_id))
        .filter((p) => {
          const f = this.state.nearbySpeciesFilter;
          if (f === 'dog' && p.species !== 'dog') return false;
          if (f === 'cat' && p.species !== 'cat') return false;
          if (f === 'walking' && !p.isWalkingNow) return false;
          if (this.state.nearbyVaccineOnly && !p.vaccine_verified) return false;
          return true;
        })
        .sort((a, b) => {
          if (this.state.nearbySortBy === 'active') return a.activeMinutesAgo - b.activeMinutesAgo;
          return a.fuzzyDistanceM - b.fuzzyDistanceM;
        });
    },

    getFilteredPosts() {
      const { homeFeedTab, homeTopicFilter, homeSearchQuery } = this.state;
      const q = homeSearchQuery.trim().toLowerCase();

      return this.posts.filter((post) => {
        if (this.isBlockedUser(post.user_id)) return false;
        const pet = this.getPetById(post.pet_id);
        if (homeFeedTab === 'follow' && pet && pet.user_id !== this.state.currentUserId && !pet.followed) {
          return false;
        }
        if (homeFeedTab === 'hot' && post.like_count < 120 && post.user_id !== this.state.currentUserId) {
          return false;
        }
        if (homeTopicFilter !== '全部' && !post.topic_tags.includes(homeTopicFilter)) {
          return false;
        }
        if (q) {
          const hay = [
            post.content,
            post.location_name,
            ...(post.topic_tags || []),
            pet ? pet.name : '',
            pet ? pet.breed : ''
          ].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }
  };
})();
