const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');

Page({
  data: {
    familyName: '',
    menuReview: false,
    stats: { activeDishes: 0, pendingDishes: 0, pendingFeedback: 0 }
  },

  onLoad(options) {
    const menuReview = !!(options && options.mode === 'menuReview');
    this.setData({ menuReview });
    if (menuReview) {
      wx.setNavigationBarTitle({ title: '发布菜单 · 投稿审核' });
    }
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
      const [dishStats, fbRes, sgRes] = await Promise.all([
        call('dishService', 'stats'),
        call('feedbackService', 'list', { status: 'pending' }),
        call('suggestionService', 'list', { status: 'pending' })
      ]);
      const pendingFeedback = ((fbRes && fbRes.list) || []).length + ((sgRes && sgRes.list) || []).length;
      this.setData({
        stats: Object.assign({ activeDishes: 0, pendingDishes: 0 }, dishStats || {}, { pendingFeedback })
      });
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
    wx.navigateTo({ url: '/pagesCreator/feedback/feedback' });
  }
});
