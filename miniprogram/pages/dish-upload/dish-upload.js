const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');
const { pickAndUploadDishImage } = require('../../utils/image.js');

const CATEGORIES = ['荤菜', '素菜', '汤羹', '主食', '其他'];
const STATUS_META = {
  active: { text: '已上架', cls: 'tag-green' },
  pending_review: { text: '待审核', cls: 'tag-gray' },
  rejected: { text: '已驳回', cls: 'tag-red' },
  off_shelf: { text: '已下架', cls: 'tag-gray' }
};
const DISH_STATUS_META = {
  active: { text: '在架', cls: 'tag-green' },
  pending_review: { text: '待审核', cls: 'tag-gray' },
  off_shelf: { text: '已下架', cls: 'tag-gray' },
  rejected: { text: '已驳回', cls: 'tag-red' }
};

function emptyForm() {
  return { imageFileID: '', name: '', ingredientsText: '', cookTime: '', steps: [''] };
}

const cachedUser = app.globalData.user;
const cachedCreator = !!(cachedUser && cachedUser.status === 'active' && cachedUser.role === 'creator');

Page({
  data: {
    categories: CATEGORIES,
    categoryIndex: 0,
    uploading: false,
    saving: false,
    form: emptyForm(),
    mine: [],
    isCreator: cachedCreator,
    ready: !!cachedUser,
    // 管理员：菜品库
    dishTabs: [
      { label: '全部', value: '' },
      { label: '在架', value: 'active' },
      { label: '待审核', value: 'pending_review' },
      { label: '已下架', value: 'off_shelf' }
    ],
    dishStatus: '',
    dishList: [],
    dishLoading: false
  },

  async onShow() {
    try {
      const user = await app.ensureLogin();
      const isCreator = user.status === 'active' && user.role === 'creator';
      wx.setNavigationBarTitle({ title: isCreator ? '菜品库' : '传菜品' });
      this.setData({ isCreator, ready: true });
      if (isCreator) {
        this.loadDishList();
      } else {
        this.loadMine();
      }
    } catch (err) {
      this.setData({ ready: true });
      toastError(err);
    }
  },

  /** ===== 管理员：菜品库 ===== */
  onDishTab(e) {
    this.setData({ dishStatus: e.currentTarget.dataset.value });
    this.loadDishList();
  },

  async loadDishList() {
    this.setData({ dishLoading: true });
    try {
      const res = await call('dishService', 'listDishes', { status: this.data.dishStatus });
      const dishList = (res.list || []).map((d) => {
        const meta = DISH_STATUS_META[d.status] || { text: d.status, cls: 'tag-gray' };
        return Object.assign({}, d, {
          statusText: meta.text,
          statusClass: meta.cls,
          stepCount: (d.steps || []).length,
          firstStep: (d.steps || [])[0] || ''
        });
      });
      this.setData({ dishList, dishLoading: false });
    } catch (err) {
      this.setData({ dishLoading: false });
      toastError(err);
    }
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
      this.loadDishList();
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
          this.loadDishList();
        } catch (err) {
          toastError(err);
        }
      }
    });
  },

  /** ===== 成员：传菜品 ===== */
  async loadMine() {
    try {
      const res = await call('dishService', 'mySubmissions');
      const mine = (res.list || []).map((d) => {
        const meta = STATUS_META[d.status] || { text: d.status, cls: 'tag-gray' };
        return Object.assign({}, d, { statusText: meta.text, statusClass: meta.cls });
      });
      this.setData({ mine });
    } catch (err) {
      // 未加入家庭时静默提示，不打断上传页浏览
      if (!/尚未加入/.test(err.message || '')) toastError(err);
    }
  },

  onInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['form.' + key]: e.detail.value });
  },

  onCategoryChange(e) {
    this.setData({ categoryIndex: Number(e.detail.value) });
  },

  async onPickImage() {
    if (this.data.uploading) return;
    this.setData({ uploading: true });
    try {
      const fileID = await pickAndUploadDishImage();
      if (fileID) this.setData({ 'form.imageFileID': fileID });
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ uploading: false });
    }
  },

  onStepInput(e) {
    const i = Number(e.currentTarget.dataset.index);
    this.setData({ ['form.steps[' + i + ']']: e.detail.value });
  },

  onAddStep() {
    this.setData({ 'form.steps': this.data.form.steps.concat(['']) });
  },

  onRemoveStep(e) {
    const i = Number(e.currentTarget.dataset.index);
    const steps = this.data.form.steps.slice();
    steps.splice(i, 1);
    this.setData({ 'form.steps': steps.length ? steps : [''] });
  },

  onViewDish(e) {
    wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + e.currentTarget.dataset.id });
  },

  async onSubmit() {
    if (this.data.saving || this.data.uploading) return;
    const f = this.data.form;
    this.setData({ saving: true });
    try {
      const res = await call('dishService', 'createDish', {
        name: f.name,
        category: CATEGORIES[this.data.categoryIndex],
        imageFileID: f.imageFileID,
        ingredients: f.ingredientsText,
        cookTime: f.cookTime,
        steps: f.steps
      });
      wx.showToast({
        title: res.status === 'active' ? '菜品已创建' : '已提交，等待审核',
        icon: 'success'
      });
      this.setData({ form: emptyForm(), categoryIndex: 0, saving: false });
      this.loadMine();
    } catch (err) {
      toastError(err);
      this.setData({ saving: false });
    }
  }
});
