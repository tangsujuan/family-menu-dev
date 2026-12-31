const { call, toastError } = require('../../utils/cloud.js');

const STATUS_TEXT = {
  active: '在架',
  pending_review: '待审核',
  rejected: '已驳回',
  off_shelf: '已下架'
};

Page({
  data: { dish: null, statusText: '', loading: true },

  onLoad(options) {
    const id = options && options.id;
    if (!id) {
      this.setData({ loading: false });
      return;
    }
    this.loadDish(id);
  },

  async loadDish(dishId) {
    try {
      const res = await call('dishService', 'getDish', { dishId });
      const dish = res.dish;
      this.setData({
        dish,
        statusText: STATUS_TEXT[dish.status] || dish.status,
        loading: false
      });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  onPreview(e) {
    const src = e.currentTarget.dataset.src;
    if (!src) return;
    wx.previewImage({ urls: [src], current: src });
  }
});
