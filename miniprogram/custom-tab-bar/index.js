Component({
  data: {
    selected: 0,
    unread: 0,
    hidden: false
  },

  methods: {
    onSwitchTab(e) {
      const path = e.currentTarget.dataset.path;
      const index = Number(e.currentTarget.dataset.index);
      if (this.data.selected === index) return;
      wx.switchTab({ url: path });
    },

    onTapPublish() {
      if (wx.vibrateShort) {
        wx.vibrateShort({ type: 'light' });
      }
      wx.navigateTo({ url: '/pages/publish/index' });
    }
  }
});
