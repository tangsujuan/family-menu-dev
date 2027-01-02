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
    // 管理员或登录态未确认时先隐藏原页面，避免点击标签时闪现「传菜品」
    showMemberView: !cachedCreator && !!cachedUser
  },

  onLoad() {
    if (cachedCreator) wx.setNavigationBarTitle({ title: '菜品库' });
  },

  onShow() {
    this.checkCreatorEntry();
  },

  onTabItemTap() {
    // 同一次点击若 onShow 已完成跳转，不再重复 push
    if (this._creatorNavAt && Date.now() - this._creatorNavAt < 600) return;
    this._creatorEntered = false;
    this.checkCreatorEntry();
  },

  /** 管理员点「菜品库」标签时直接跳转菜品库；成员保持传菜品 */
  checkCreatorEntry() {
    if (this._creatorEntered || this._creatorChecking) return;
    const user = app.globalData.user;
    if (user && user.status === 'active') {
      this.handleCreatorCheck(user.role === 'creator');
      return;
    }
    this._creatorChecking = true;
    app.ensureLogin().then((u) => {
      this.handleCreatorCheck(u.role === 'creator' && u.status === 'active');
    }).catch(toastError).finally(() => {
      this._creatorChecking = false;
    });
  },

  handleCreatorCheck(isCreator) {
    this.setData({ isCreator, showMemberView: !isCreator });
    if (isCreator) {
      wx.setNavigationBarTitle({ title: '菜品库' });
      this._creatorEntered = true;
      this._creatorNavAt = Date.now();
      wx.navigateTo({ url: '/pagesCreator/dish-list/dish-list' });
    } else {
      this.loadMine();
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
