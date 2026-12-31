const { call, toastError } = require('../../utils/cloud.js');

Page({
  data: { list: [], loading: false },

  onShow() {
    this.loadList();
  },

  async loadList() {
    this.setData({ loading: true });
    try {
      const res = await call('dishService', 'listDishes', { status: 'pending_review' });
      const list = (res.list || []).map((d) => Object.assign({}, d, {
        ingredientsText: (d.ingredients || []).join('、')
      }));
      this.setData({ list, loading: false });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  onApprove(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '通过审核',
      content: '通过后该菜品将进入菜品库并可在菜单中选用。',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await call('dishService', 'reviewDish', { dishId: id, approve: true });
          wx.showToast({ title: '已通过上架', icon: 'success' });
          this.loadList();
        } catch (err) {
          toastError(err);
        }
      }
    });
  },

  onReject(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '驳回原因',
      editable: true,
      placeholderText: '告诉成员需要怎么改，如：缺少主料/做法不完整',
      confirmColor: '#D9534F',
      success: async (res) => {
        if (!res.confirm) return;
        const note = (res.content || '').trim();
        if (!note) {
          wx.showToast({ title: '请填写驳回原因', icon: 'none' });
          return;
        }
        try {
          await call('dishService', 'reviewDish', { dishId: id, approve: false, note });
          wx.showToast({ title: '已驳回', icon: 'success' });
          this.loadList();
        } catch (err) {
          toastError(err);
        }
      }
    });
  }
});
