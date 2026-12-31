const { call, toastError } = require('../../utils/cloud.js');

const STATUS_META = {
  active: { text: '在架', cls: 'tag-green' },
  pending_review: { text: '待审核', cls: 'tag-gray' },
  off_shelf: { text: '已下架', cls: 'tag-gray' },
  rejected: { text: '已驳回', cls: 'tag-red' }
};

Page({
  data: {
    tabs: [
      { label: '全部', value: '' },
      { label: '在架', value: 'active' },
      { label: '待审核', value: 'pending_review' },
      { label: '已下架', value: 'off_shelf' }
    ],
    status: '',
    list: [],
    loading: false
  },

  onShow() {
    this.loadList();
  },

  async onPullDownRefresh() {
    await this.loadList();
    wx.stopPullDownRefresh();
  },

  onTab(e) {
    this.setData({ status: e.currentTarget.dataset.value });
    this.loadList();
  },

  async loadList() {
    this.setData({ loading: true });
    try {
      const res = await call('dishService', 'listDishes', { status: this.data.status });
      const list = (res.list || []).map((d) => {
        const meta = STATUS_META[d.status] || { text: d.status, cls: 'tag-gray' };
        return Object.assign({}, d, {
          statusText: meta.text,
          statusClass: meta.cls,
          stepCount: (d.steps || []).length,
          firstStep: (d.steps || [])[0] || ''
        });
      });
      this.setData({ list, loading: false });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  onView(e) {
    wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + e.currentTarget.dataset.id });
  },

  onCreate() {
    wx.navigateTo({ url: '/pagesCreator/dish-edit/dish-edit' });
  },

  onEdit(e) {
    wx.navigateTo({ url: '/pagesCreator/dish-edit/dish-edit?id=' + e.currentTarget.dataset.id });
  },

  async onToggle(e) {
    const { id, status } = e.currentTarget.dataset;
    try {
      await call('dishService', 'setDishStatus', { dishId: id, status });
      wx.showToast({ title: status === 'active' ? '已上架' : '已下架', icon: 'success' });
      this.loadList();
    } catch (err) {
      toastError(err);
    }
  },

  onDelete(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.showModal({
      title: '删除菜品',
      content: `确定删除「${name}」？删除后不可恢复，已发布的菜单里将不再显示该菜。`,
      confirmColor: '#D9534F',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await call('dishService', 'removeDish', { dishId: id });
          wx.showToast({ title: '已删除', icon: 'success' });
          this.loadList();
        } catch (err) {
          toastError(err);
        }
      }
    });
  }
});
