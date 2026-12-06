/* ==========================================================================
   爪友圈微信小程序 — 离线/真机兜底初始种子数据（与 SQLite 后端结构 1:1 对齐）
   ========================================================================== */

function createInitialSeed() {
  return {
    preferences: {
      currentCity: '合肥',
      activePetId: 'pet_qixi',
      locationGranted: true,
      wxSubscribeEnabled: true,
      privacyStrangerWalk: true,
      privacyShowVaccine: true,
      datingPosterPetId: 'pet_qixi',
      datingPosterTheme: 'warm',
      datingPosterSlogan: '两岁阳光金毛弟弟，狂犬+联苗齐全，会接飞盘不护食，想找周末一起去草坪奔跑的好朋友！',
      accountDeletedDemo: false
    },

    users: [
      { id: 'u_me', nickname: '爱宠主人', displayId: '987654321', avatar: '/assets/icons/owner_avatar.png', city: '合肥', following: 42, followers: 186, likesReceived: '1.2k' },
      { id: 'u_lucky', nickname: '阿泽在遛弯', displayId: '100201', avatar: '/assets/icons/owner_avatar.png', city: '合肥', following: 65, followers: 328, likesReceived: '2.1k' },
      { id: 'u_naicha', nickname: '林小鹿', displayId: '100202', avatar: '/assets/icons/owner_avatar.png', city: '合肥', following: 88, followers: 512, likesReceived: '4.3k' },
      { id: 'u_oreo', nickname: '飞盘老周', displayId: '100203', avatar: '/assets/icons/owner_avatar.png', city: '合肥', following: 51, followers: 690, likesReceived: '5.8k' },
      { id: 'u_tuanzi', nickname: '甜桃妈妈', displayId: '100204', avatar: '/assets/icons/owner_avatar.png', city: '合肥', following: 120, followers: 430, likesReceived: '3.1k' },
      { id: 'u_paofu', nickname: '苏苏养猫记', displayId: '100205', avatar: '/assets/icons/owner_avatar.png', city: '合肥', following: 74, followers: 910, likesReceived: '8.2k' }
    ],

    pets: [
      {
        id: 'pet_qixi', user_id: 'u_me', name: '七喜', species: 'dog', breed: '金毛犬', gender: 'male', ageText: '2岁',
        birthday: '2024-10-15', tags: ['社牛本牛', '飞盘十级', '温顺亲人'],
        vaccine_verified: true, neutered: true, leash_habit: true,
        avatar: '/assets/images/golden_park.jpg', markerIcon: '/assets/avatars/golden_park.jpg', is_default: true,
        bio: '看到草坪和网球就走不动道的阳光大金毛，最喜欢交新朋友！',
        album: ['/assets/images/golden_park.jpg', '/assets/images/lawn_event.jpg'],
        fuzzyLat: 31.8162, fuzzyLng: 117.2234, fuzzyDistanceM: 0
      },
      {
        id: 'pet_nuomi', user_id: 'u_me', name: '糯米', species: 'cat', breed: '海双布偶猫', gender: 'female', ageText: '1岁半',
        birthday: '2025-05-20', tags: ['慢热甜妹', '冻干脑袋', '窗台观察员'],
        vaccine_verified: true, neutered: true, leash_habit: true,
        avatar: '/assets/images/ragdoll_sun.jpg', markerIcon: '/assets/avatars/ragdoll_sun.jpg', is_default: false,
        bio: '在家是粘人精小公主，好天气会坐宠物推车去绿轴晒太阳~',
        album: ['/assets/images/ragdoll_sun.jpg', '/assets/images/british_cat.jpg'],
        fuzzyLat: 31.8162, fuzzyLng: 117.2234, fuzzyDistanceM: 0
      },
      {
        id: 'pet_lucky', user_id: 'u_lucky', name: '柯基Lucky', species: 'dog', breed: '威尔士柯基', gender: 'male', ageText: '1岁8个月',
        birthday: '2025-03-18', tags: ['电动肥臀', '脾气超好', '随行牵绳'],
        vaccine_verified: true, neutered: true, leash_habit: true, followed: true,
        avatar: '/assets/images/corgi_walk.jpg', markerIcon: '/assets/avatars/corgi_walk.jpg',
        city: '合肥', fuzzyLat: 31.8186, fuzzyLng: 117.2210, fuzzyDistanceM: 280,
        activeMinutesAgo: 3, isWalkingNow: true, walkSpot: '天鹅湖公园南草坪',
        statusMood: '正在南草坪追泡泡，求同体型修狗偶遇一起放电！',
        bio: '底盘超稳的小短腿，对所有狗狗都超友好，从不护食护玩具~',
        album: ['/assets/images/corgi_walk.jpg', '/assets/images/puppy_party.jpg']
      },
      {
        id: 'pet_naicha', user_id: 'u_naicha', name: '猫咪奶茶', species: 'cat', breed: '金渐层英短', gender: 'female', ageText: '2岁',
        birthday: '2024-11-08', tags: ['圆脸大眼', '好奇宝宝', '可推车出门'],
        vaccine_verified: true, neutered: true, leash_habit: true, followed: true,
        avatar: '/assets/images/british_cat.jpg', markerIcon: '/assets/avatars/british_cat.jpg',
        city: '合肥', fuzzyLat: 31.8138, fuzzyLng: 117.2268, fuzzyDistanceM: 350,
        activeMinutesAgo: 12, isWalkingNow: false, walkSpot: '绿轴公园木栈道',
        statusMood: '周末天气好会坐宠物推车去绿轴晒太阳，欢迎猫友贴贴~',
        bio: '十斤半的实心小金猪，给点猫条就能摸肚皮。',
        album: ['/assets/images/british_cat.jpg', '/assets/images/ragdoll_sun.jpg']
      },
      {
        id: 'pet_oreo', user_id: 'u_oreo', name: '奥利奥', species: 'dog', breed: '边境牧羊犬', gender: 'male', ageText: '3岁',
        birthday: '2023-09-12', tags: ['飞盘搭子', '智商在线', '精力旺盛'],
        vaccine_verified: true, neutered: true, leash_habit: true, followed: false,
        avatar: '/assets/images/border_collie.jpg', markerIcon: '/assets/avatars/border_collie.jpg',
        city: '合肥', fuzzyLat: 31.8195, fuzzyLng: 117.2275, fuzzyDistanceM: 430,
        activeMinutesAgo: 6, isWalkingNow: true, walkSpot: '骆岗中央公园萌宠区',
        statusMood: '带了3个软飞盘！有没有金毛/边牧/拉布拉多一起跑圈？',
        bio: '接飞盘命中率 95%，会握手转圈装死，寻找耐跑型玩伴！',
        album: ['/assets/images/border_collie.jpg', '/assets/images/golden_park.jpg']
      },
      {
        id: 'pet_tuanzi', user_id: 'u_tuanzi', name: '棉花糖团子', species: 'dog', breed: '比熊犬', gender: 'female', ageText: '1岁2个月',
        birthday: '2025-09-25', tags: ['小型犬友好', '粘人小甜豆', '已打全苗'],
        vaccine_verified: true, neutered: false, leash_habit: true, followed: false,
        avatar: '/assets/images/puppy_party.jpg', markerIcon: '/assets/avatars/puppy_party.jpg',
        city: '合肥', fuzzyLat: 31.8130, fuzzyLng: 117.2192, fuzzyDistanceM: 490,
        activeMinutesAgo: 19, isWalkingNow: true, walkSpot: '翡翠湖迎宾草坪',
        statusMood: '刚洗完澡香喷喷的，想找温柔的小型犬妹妹交朋友~',
        bio: '移动的白色棉花糖，胆子一点点大起来啦！',
        album: ['/assets/images/puppy_party.jpg', '/assets/images/indoor_party.jpg']
      }
    ],

    posts: [
      {
        id: 'post_1', user_id: 'u_lucky', pet_id: 'pet_lucky', city: '合肥',
        content: '今天合肥的阳光也太舒服啦☀️ 带 Lucky 来天鹅湖大草坪狂奔了四十分钟，偶遇了两只超有礼貌的大金毛！周末下午准备再组个小型狗狗奔跑局，全程牵绳+备好拾便袋，附近毛孩子一起来玩呀🐾',
        media_type: 'images', video_duration: '',
        media_urls: ['/assets/images/corgi_walk.jpg', '/assets/images/golden_park.jpg'],
        topic_tags: ['遛狗', '日常', '合肥同城局'],
        location_name: '合肥·天鹅湖公园南草坪', distance_text: '280m',
        like_count: 128, liked: true, collect_count: 36, collected: false, share_count: 14,
        created_text: '18分钟前', status: 'approved',
        comments: [
          {
            id: 'c_101', pet_id: 'pet_qixi', pet_name: '七喜', pet_gender: 'male', pet_avatar: '/assets/images/golden_park.jpg',
            content: '哈哈刚才接飞盘那只金毛就是本汪！周六下午老地方不见不散呀🎾', time: '12分钟前',
            replies: [
              { id: 'r_201', pet_id: 'pet_lucky', pet_name: '柯基Lucky', pet_gender: 'male', reply_to: '七喜', content: '哇原来是七喜哥哥！你接飞盘太帅啦，周六带小零食分你吃~', time: '9分钟前' }
            ]
          },
          {
            id: 'c_102', pet_id: 'pet_tuanzi', pet_name: '棉花糖团子', pet_gender: 'female', pet_avatar: '/assets/images/puppy_party.jpg',
            content: '草坪干不干净呀？一岁小比熊能报名跟哥哥姐姐一起玩嘛~', time: '5分钟前', replies: []
          }
        ]
      },
      {
        id: 'post_2', user_id: 'u_oreo', pet_id: 'pet_oreo', city: '合肥',
        content: '【35秒训犬干货】很多宠友问奥利奥怎么练出“草坪远距离一叫就回”和定格接盘的！其实只要掌握响片奖励节奏 + 10米长绳过渡，两周就能稳稳唤回👇',
        media_type: 'video', video_duration: '00:35',
        media_urls: ['/assets/images/border_collie.jpg'],
        topic_tags: ['养宠经验', '萌宠', '遛狗'],
        location_name: '合肥·骆岗中央公园萌宠乐园', distance_text: '430m',
        like_count: 342, liked: false, collect_count: 189, collected: true, share_count: 56,
        created_text: '1小时前', status: 'approved',
        comments: [
          { id: 'c_103', pet_id: 'pet_lucky', pet_name: '柯基Lucky', pet_gender: 'male', pet_avatar: '/assets/images/corgi_walk.jpg', content: '马住！我家小短腿看到蝴蝶就耳朵失灵，今晚拿小肉干练起来😂', time: '38分钟前', replies: [] }
        ]
      },
      {
        id: 'post_3', user_id: 'u_naicha', pet_id: 'pet_naicha', city: '合肥',
        content: '午后三点的奶油色阳光洒在飘窗上，奶茶揣着小手手打呼噜的声音真的太治愈了🧡 顺便问问同城猫友，换季掉毛期你们给主子吃哪款鱼油呀？',
        media_type: 'images', video_duration: '',
        media_urls: ['/assets/images/british_cat.jpg', '/assets/images/ragdoll_sun.jpg'],
        topic_tags: ['萌宠', '日常', '养宠经验'],
        location_name: '合肥·绿轴公园西侧社区', distance_text: '350m',
        like_count: 96, liked: false, collect_count: 27, collected: false, share_count: 8,
        created_text: '2小时前', status: 'approved', comments: []
      }
    ],

    walk_teams: [
      {
        id: 'ev_luogang_run', creator_id: 'u_oreo', organizerRole: '官方联办',
        title: '周末大草坪狂欢！狗狗奔跑会', type: 'event', city: '合肥',
        location_name: '合肥·骆岗公园', detail_address: '骆岗中央公园锦绣草坪东区（专属围栏草坪）',
        start_time: '周六 14:00', current_members: 24, max_members: 50,
        cover_url: '/assets/images/lawn_event.jpg',
        event_tags: [{ label: '周末遛狗', style: 'warm' }, { label: '免费报名', style: 'safe' }],
        safety_tags: ['需牵绳', '已打疫苗', '禁发情期'],
        joined: false, desc: '5000㎡ 阳光围栏草坪开放日！现场设趣味跨栏与鲜食试吃台，凭疫苗本入场领伴手礼。'
      },
      {
        id: 'ev_indoor_small', creator_id: 'u_tuanzi', organizerRole: '宠友主理',
        title: '室内小型犬聚会', type: 'event', city: '合肥',
        location_name: '合肥·天鹅湖万象汇爪爪客厅', detail_address: '潜山路万象汇 L1 宠物友好花园馆',
        start_time: '周日 15:00', current_members: 14, max_members: 20,
        cover_url: '/assets/images/indoor_party.jpg',
        event_tags: [{ label: '室内派对', style: 'warm' }, { label: '免费', style: 'safe' }],
        safety_tags: ['肩高<35cm', '已打疫苗'],
        joined: true, desc: '专为比熊、泰迪、博美、柯基幼犬准备的恒温社交局，社恐小狗也能安心交朋友~'
      },
      {
        id: 'wt_swanlake', creator_id: 'u_lucky', captainPetId: 'pet_lucky',
        title: '周六下午天鹅湖草坪遛狗局', type: 'walk', city: '合肥',
        parkName: '合肥天鹅湖', location_name: '天鹅湖公园南草坪',
        lat: 31.8162, lng: 117.2234,
        start_time: '12月12日 周六 15:00', max_members: 8,
        memberPetIds: ['pet_lucky', 'pet_naicha', 'pet_oreo', 'pet_tuanzi'],
        safety_tags: ['需牵绳', '已打疫苗', '禁发情期'],
        routeDistanceKm: '2.6 km 环湖草坪线',
        joinState: 'none', conversationId: 'conv_team_swanlake',
        note: '先在南草坪自由嗅闻社交20分钟，再沿着树荫步道慢走半圈天鹅湖，队长备了折叠水碗！'
      },
      {
        id: 'wt_luogang_frisbee', creator_id: 'u_oreo', captainPetId: 'pet_oreo',
        title: '周日傍晚骆岗公园中大型犬飞盘队', type: 'walk', city: '合肥',
        parkName: '合肥骆岗公园', location_name: '骆岗中央公园萌宠草坪',
        lat: 31.7685, lng: 117.3021,
        start_time: '12月13日 周日 17:00', max_members: 6,
        memberPetIds: ['pet_oreo', 'pet_qixi', 'pet_lucky'],
        safety_tags: ['需牵绳', '已打疫苗', '禁发情期'],
        routeDistanceKm: '3.2 km 大草坪折返线',
        joinState: 'approved', conversationId: 'conv_team_luogang',
        note: '适合金毛、边牧、柯基等精力旺盛选手，一起接软飞盘放电！'
      }
    ],

    interestGroups: [
      { id: 'grp_golden', name: '合肥金毛微笑天使群', regionTag: '合肥同城 · 品种群', membersCount: 386, todayPosts: 42, avatar: '/assets/images/golden_park.jpg', joined: true, conversationId: 'conv_grp_golden', hotTopic: '大家冬季带金毛游泳去哪家恒温泳池烘干最干净？' },
      { id: 'grp_corgi', name: '天鹅湖柯基小短腿联盟', regionTag: '政务区 · 品种群', membersCount: 264, todayPosts: 29, avatar: '/assets/images/corgi_walk.jpg', joined: false, conversationId: 'conv_grp_corgi', hotTopic: '周五晚 7 点半绿轴草坪夜光项圈局接龙啦！' },
      { id: 'grp_cat', name: '合肥喵星人科学喂养 & 互助社', regionTag: '合肥同城 · 猫咪群', membersCount: 519, todayPosts: 68, avatar: '/assets/images/british_cat.jpg', joined: true, conversationId: 'conv_grp_cat', hotTopic: '节假日同小区上门喂猫实名互助登记表已更新~' }
    ],

    conversations: [
      {
        id: 'conv_qixi_friend', isGroup: false, targetPetId: 'pet_oreo', targetUserId: 'u_oreo',
        title: '金毛搭子·奥利奥', gender: 'male', avatar: '/assets/images/golden_park.jpg',
        unreadCount: 1, updatedText: '2小时前', scheduleBanner: '📅 约遛待确认：周六 14:00 骆岗公园草坪',
        messages: [
          { id: 'im_1', sender: 'them', msg_type: 'walk_invite', walkTime: '周六 14:00', walkLocation: '合肥·骆岗公园锦绣草坪', note: '七喜哥哥！周六下午骆岗大草坪奔跑会一起组队出发呀？', inviteStatus: 'pending', created_at: '14:18' },
          { id: 'im_2', sender: 'them', msg_type: 'text', content: '哈哈好呀，周末骆岗公园见！', created_at: '2小时前' }
        ]
      },
      {
        id: 'conv_naicha', isGroup: false, targetPetId: 'pet_naicha', targetUserId: 'u_naicha',
        title: '猫咪奶茶', gender: 'female', avatar: '/assets/images/british_cat.jpg',
        unreadCount: 0, updatedText: '昨天', scheduleBanner: '',
        messages: [
          { id: 'im_3', sender: 'me', myPetName: '糯米', msg_type: 'text', content: '奶茶毛色也太油亮了吧！平时主食冻干喂哪一款呀？', created_at: '昨天 16:10' },
          { id: 'im_4', sender: 'them', msg_type: 'text', content: '它平时吃这个牌子的猫粮吗？周末带猫条换着试吃~', created_at: '昨天 16:24' }
        ]
      },
      {
        id: 'conv_lucky', isGroup: false, targetPetId: 'pet_lucky', targetUserId: 'u_lucky',
        title: '柯基Lucky', gender: 'male', avatar: '/assets/images/corgi_walk.jpg',
        unreadCount: 0, updatedText: '星期四', scheduleBanner: '📅 已达成约遛：天鹅湖公园南草坪',
        messages: [
          { id: 'im_5', sender: 'them', msg_type: 'location', locationName: '合肥·天鹅湖公园南草坪东侧树荫', distance: '距你约 280m', created_at: '星期四 17:20' },
          { id: 'im_6', sender: 'them', msg_type: 'text', content: '收到，等下见！', created_at: '星期四 17:22' }
        ]
      },
      {
        id: 'conv_team_swanlake', isGroup: true, teamId: 'wt_swanlake',
        title: '🚩 天鹅湖周六遛狗局 (5/8)', avatar: '/assets/images/corgi_walk.jpg',
        unreadCount: 0, updatedText: '刚刚', scheduleBanner: '📍 集合点：12月12日 周六 15:00 天鹅湖公园南草坪',
        messages: [
          { id: 'im_g1', sender: 'them', senderName: '队长·柯基Lucky', msg_type: 'text', content: '欢迎各位毛孩子家长！周六下午气温 16℃ 大晴天，记得系好牵引绳带好水碗哦🐾', created_at: '10:30' }
        ]
      }
    ],

    notificationBuckets: {
      likes: [
        { id: 'nl_1', petName: '柯基Lucky', avatar: '/assets/images/corgi_walk.jpg', detail: '赞了「七喜」的草坪接飞盘照片', time: '10分钟前', unread: true },
        { id: 'nl_2', petName: '棉花糖团子', avatar: '/assets/images/puppy_party.jpg', detail: '收藏了你的养宠经验动态', time: '1小时前', unread: false }
      ],
      follows: [
        { id: 'nf_1', petId: 'pet_oreo', petName: '奥利奥', avatar: '/assets/images/border_collie.jpg', detail: '边境牧羊犬 · 3岁 关注了你', time: '25分钟前', unread: true }
      ],
      comments: [
        { id: 'nc_1', petName: '柯基Lucky', avatar: '/assets/images/corgi_walk.jpg', detail: '回复 @七喜：周六带小零食分你吃~', time: '9分钟前', unread: true }
      ]
    },

    walkRecords: [
      { id: 'wr_1', date: '今天 08:15', petName: '七喜', park: '天鹅湖公园环湖步道', distanceKm: 3.4, durationMin: 48, buddiesText: '柯基Lucky' },
      { id: 'wr_2', date: '12月04日 17:40', petName: '七喜', park: '绿轴公园阳光大草坪', distanceKm: 2.8, durationMin: 40, buddiesText: '奥利奥、棉花糖团子' },
      { id: 'wr_3', date: '12月02日 15:20', petName: '糯米', park: '绿轴木栈道（推车晒太阳）', distanceKm: 1.5, durationMin: 35, buddiesText: '猫咪奶茶' }
    ],

    blacklist: [
      { userId: 'u_spam_demo', nickname: '宠物粮低价批发号', reason: '频繁发送营销广告', blockedAt: '2026-11-28' }
    ],

    reports: []
  };
}

module.exports = {
  createInitialSeed
};
