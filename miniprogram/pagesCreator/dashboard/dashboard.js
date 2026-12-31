const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');

Page({
  data: {
    familyName: '',
    stats: { activeDishes: 0, pendingDishes: 0 }
  },

  async onShow() {
    try {
      const user = await app.ensureLogin();
      if (user.role !== 'creator' || user.status !== 'active') {
        wx.showToast({ title: '仅创建者可进入', icon: 'none' });
        setTimeout(() => wx.navigateBack(), 800);
        return;
      }
      this.setData({ familyName: user.familyName || '田螺老王子的饭桌' });
      const stats = await call('dishService', 'stats');
      this.setData({ stats: stats || { activeDishes: 0, pendingDishes: 0 } });
    } catch (err) {
      toastError(err);
    }
  },

  goDishList() {
    wx.navigateTo({ url: '/pagesCreator/dish-list/dish-list' });
  },

  goMenuPublish() {
    wx.navigateTo({ url: '/pagesCreator/menu-publish/menu-publish' });
  },

  goReview() {
    wx.navigateTo({ url: '/pagesCreator/dish-review/dish-review' });
  },

  goMembers() {
    wx.navigateTo({ url: '/pagesCreator/members/members' });
  },

  goOrders() {
    wx.navigateTo({ url: '/pagesCreator/orders/orders' });
  },

  goFeedback() {
    wx.showToast({ title: '下一步接入：意见与新菜建议', icon: 'none' });
  }
});
