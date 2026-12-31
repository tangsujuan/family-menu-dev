const app = getApp();
const { toastError } = require('../../utils/cloud.js');

Page({
  data: { user: null, familyName: '' },

  async onShow() {
    try {
      const user = await app.ensureLogin();
      if (user.role !== 'creator' || user.status !== 'active') {
        wx.showToast({ title: '仅创建者可进入', icon: 'none' });
        setTimeout(() => wx.navigateBack(), 800);
        return;
      }
      this.setData({ user, familyName: user.familyName });
    } catch (err) {
      toastError(err);
    }
  }
});
