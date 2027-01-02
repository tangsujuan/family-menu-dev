const app = getApp();

Page({
  data: {
    openid: '',
    fixedTotalCount: 0,
    fixedBoundCount: 0,
    loading: true
  },

  async onShow() {
    await this.refresh();
  },

  async refresh() {
    this.setData({ loading: true });
    try {
      const user = await app.refreshUser();
      this.setData({
        openid: user.currentOpenid || '',
        fixedTotalCount: user.fixedTotalCount || 0,
        fixedBoundCount: user.fixedBoundCount || 0,
        loading: false
      });
    } catch (err) {
      this.setData({ loading: false });
      wx.showToast({ title: (err && err.message) || '读取身份失败', icon: 'none' });
    }
  },

  onCopyOpenid() {
    const openid = this.data.openid;
    if (!openid) return;
    wx.setClipboardData({
      data: openid,
      success: () => wx.showToast({ title: '已复制 openid', icon: 'success' })
    });
  },

  onRetry() {
    wx.switchTab({ url: '/pages/index/index' });
  }
});
