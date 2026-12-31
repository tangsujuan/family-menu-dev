const app = getApp();
const { toastError } = require('../../utils/cloud.js');

Page({
  data: {
    user: null,
    familyName: ''
  },

  async onShow() {
    try {
      const user = await app.ensureLogin();
      this.setData({
        user,
        familyName: user.familyName || '田螺老王子的饭桌'
      });
    } catch (err) {
      toastError(err);
    }
  },

  goCreator() {
    if (!this.data.user || this.data.user.role !== 'creator') return;
    wx.navigateTo({ url: '/pagesCreator/dashboard/dashboard' });
  },

  goJoin() {
    wx.navigateTo({ url: '/pages/join/join' });
  }
});
