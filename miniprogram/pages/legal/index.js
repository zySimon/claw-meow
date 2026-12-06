const DOCS = {
  privacy: {
    title: '《爪友圈隐私保护指引》',
    sections: [
      {
        title: '一、我们如何收集与使用您的信息',
        content: '1. 微信登录信息：当您授权微信登录爪友圈时，我们会收集微信平台返回的唯一标识（OpenID），用于为您创建账号、同步宠物档案与保障多端数据安全。\n2. 宠物档案信息：您在建档时主动填写的毛孩子昵称、品种、性别、生日、绝育与疫苗认证状态及性格标签，用于社区名片展示与同城约遛匹配。'
      },
      {
        title: '二、位置信息采集与 200m–500m 模糊保护规则',
        content: '1. 当您开启「附近宠友」或发布 LBS 位置打卡时，我们会申请使用您的地理位置权限（scope.userLocation）。\n2. 隐私保护红线：服务端强制对所有宠友家庭定位执行 200m–500m 随机模糊偏移处理，接口绝不向其他用户暴露精确门牌或真实经纬度。\n3. 拒绝定位授权仍可正常使用首页热门城市动态浏览功能。'
      },
      {
        title: '三、相册与相机权限用途说明',
        content: '仅在您主动选择上传宠物头像、发布动态图文/短视频、聊天发送萌照或保存「宠物相亲卡」海报至系统相册时，才会调用您的相册或相机权限，绝不后台静默读取。'
      },
      {
        title: '四、您的权利：举报、拉黑与账号注销',
        content: '1. 您可在任意宠物档案或私聊页面随时「拉黑」或「举报」不适内容，平台承诺 24 小时内人工复核处理。\n2. 您可在「我的 → 设置 → 注销爪友圈账号」提交永久注销申请（享 7 天冷静期保护，期满后彻底清除账号及全部宠物、动态与聊天记录）。'
      }
    ]
  },
  terms: {
    title: '《爪友圈用户服务协议》',
    sections: [
      {
        title: '一、平台定位与服务内容',
        content: '爪友圈是以宠物为第一社交身份的同城兴趣社区，为用户提供宠物建档、社区图文/短视频分享、附近宠友发现、同城约个遛弯、遛宠组队及宠友交流服务。'
      },
      {
        title: '二、文明养宠与线下约遛安全守则',
        content: '1. 参与同城「约个遛弯」或「遛宠组队」活动时，主人须遵守所在城市养犬管理条例，做到全程规范牵绳、随手清理宠物粪便、避让老人与儿童。\n2. 请确保出镜毛孩子处于健康、非发情期及非攻击状态，并如实展示疫苗接种情况。线下见面请选择天鹅湖、骆岗等公共开阔公园草坪。'
      },
      {
        title: '三、内容安全规范与违规处置',
        content: '1. 严禁发布涉黄涉暴、违法违规、恶意营销广告（如微商引流、假药售卖）及任何伤害/虐待动物的内容。\n2. 您发布的文字与图片将经由自动化内容安全接口审核，未通过审核的内容将被直接拦截；严重违规账号将被封禁处理。'
      },
      {
        title: '四、未成年人保护与免责提示',
        content: '未成年人请在监护人指导下使用本小程序及参加线下宠友聚会。如在社区遇到争议，请优先通过内置举报通道联系平台处理。'
      }
    ]
  }
};

Page({
  data: {
    docType: 'privacy',
    docTitle: '',
    sections: []
  },

  onLoad(options) {
    const t = (options && options.type === 'terms') ? 'terms' : 'privacy';
    this.loadDoc(t);
  },

  loadDoc(docType) {
    const doc = DOCS[docType] || DOCS.privacy;
    wx.setNavigationBarTitle({ title: doc.title.replace(/[《》]/g, '') });
    this.setData({
      docType,
      docTitle: doc.title,
      sections: doc.sections
    });
  },

  onSwitchDoc(e) {
    this.loadDoc(e.currentTarget.dataset.type);
  },

  onGoBack() {
    wx.navigateBack({
      fail: () => wx.switchTab({ url: '/pages/home/index' })
    });
  }
});
