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

function emptyForm() {
  return { imageFileID: '', name: '', ingredientsText: '', cookTime: '', steps: [''] };
}

Page({
  data: {
    categories: CATEGORIES,
    categoryIndex: 0,
    uploading: false,
    saving: false,
    form: emptyForm(),
    mine: []
  },

  onShow() {
    this.checkCreatorEntry();
  },

  onTabItemTap() {
    this._creatorEntered = false;
    this.checkCreatorEntry();
  },

  /** 管理员点「菜品库」标签时直接进入菜品库页面；成员保持传菜品 */
  async checkCreatorEntry() {
    if (this._creatorEntered || this._creatorChecking) return;
    this._creatorChecking = true;
    try {
      const user = await app.ensureLogin();
      if (user.role === 'creator' && user.status === 'active') {
        this._creatorEntered = true;
        wx.navigateTo({ url: '/pagesCreator/dish-list/dish-list' });
        return;
      }
      this.loadMine();
    } catch (err) {
      toastError(err);
    } finally {
      this._creatorChecking = false;
    }
  },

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
