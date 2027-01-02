const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');
const { pickAndUploadDishImage } = require('../../utils/image.js');

const TYPES = [
  { value: 'taste', label: '口味' },
  { value: 'recipe', label: '做法' },
  { value: 'portion', label: '份量' },
  { value: 'other', label: '其他' }
];
const TYPE_TEXT = { taste: '口味', recipe: '做法', portion: '份量', other: '其他' };
const STATUS_TEXT = {
  pending: '待处理', handled: '已回复', archived: '已归档',
  adopted: '已采纳', rejected: '未采纳'
};

function decorate(item) {
  return Object.assign({}, item, {
    statusText: STATUS_TEXT[item.status] || item.status || '待处理',
    typeText: TYPE_TEXT[item.type] || '其他',
    avatarInitial: (item.nickname || '家').slice(0, 1),
    stars: item.rating ? '★'.repeat(item.rating) + '☆'.repeat(5 - item.rating) : ''
  });
}

const cachedUser = app.globalData.user;
const cachedCreator = !!(cachedUser && cachedUser.status === 'active' && cachedUser.role === 'creator');

Page({
  data: {
    tab: 'feedback',
    types: TYPES,
    dishes: [],
    dishNames: [],
    dishIndex: -1,
    typeIndex: 0,
    content: '',
    rating: 0,
    feedbackList: [],
    name: '',
    description: '',
    reason: '',
    imageFileID: '',
    suggestionList: [],
    submitting: false,
    isCreator: cachedCreator,
    // 管理员或登录态未确认时先隐藏原页面，避免点击标签时闪现「提意见」
    showMemberView: !cachedCreator && !!cachedUser
  },

  onLoad() {
    if (cachedCreator) wx.setNavigationBarTitle({ title: '工作台' });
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

  /** 管理员点「工作台」标签时直接跳转工作台；成员保持提意见 */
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
      wx.setNavigationBarTitle({ title: '工作台' });
      this._creatorEntered = true;
      this._creatorNavAt = Date.now();
      wx.navigateTo({ url: '/pagesCreator/dashboard/dashboard?mode=menuReview' });
    } else {
      this.loadAll();
    }
  },

  async loadAll() {
    try {
      const [dishRes, fbRes, sgRes] = await Promise.all([
        call('dishService', 'listDishes'),
        call('feedbackService', 'myList'),
        call('suggestionService', 'myList')
      ]);
      const dishes = (dishRes && dishRes.list) || [];
      this.setData({
        dishes,
        dishNames: dishes.map((d) => d.name),
        feedbackList: ((fbRes && fbRes.list) || []).map(decorate),
        suggestionList: ((sgRes && sgRes.list) || []).map(decorate)
      });
    } catch (err) {
      toastError(err);
    }
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  onDishChange(e) {
    this.setData({ dishIndex: Number(e.detail.value) });
  },

  onTypeChange(e) {
    this.setData({ typeIndex: Number(e.detail.value) });
  },

  onContentInput(e) {
    this.setData({ content: e.detail.value });
  },

  onRatingTap(e) {
    const v = Number(e.currentTarget.dataset.value);
    this.setData({ rating: this.data.rating === v ? 0 : v });
  },

  async onSubmitFeedback() {
    if (this.data.submitting) return;
    const dish = this.data.dishes[this.data.dishIndex];
    if (!dish) {
      wx.showToast({ title: '请选择菜品', icon: 'none' });
      return;
    }
    const content = String(this.data.content || '').trim();
    if (content.length < 2) {
      wx.showToast({ title: '请填写至少 2 个字', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      await call('feedbackService', 'submit', {
        dishId: dish._id,
        type: TYPES[this.data.typeIndex].value,
        content,
        rating: this.data.rating
      });
      wx.showToast({ title: '意见已提交', icon: 'success' });
      this.setData({ content: '', rating: 0 });
      await this.loadAll();
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ submitting: false });
    }
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value });
  },

  onDescriptionInput(e) {
    this.setData({ description: e.detail.value });
  },

  onReasonInput(e) {
    this.setData({ reason: e.detail.value });
  },

  async onPickImage() {
    if (this.data.submitting) return;
    try {
      const fileID = await pickAndUploadDishImage();
      if (fileID) this.setData({ imageFileID: fileID });
    } catch (err) {
      toastError(err);
    }
  },

  onRemoveImage() {
    this.setData({ imageFileID: '' });
  },

  async onSubmitSuggestion() {
    if (this.data.submitting) return;
    const name = String(this.data.name || '').trim();
    if (!name) {
      wx.showToast({ title: '请填写想吃的菜名', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      await call('suggestionService', 'submit', {
        name,
        description: this.data.description,
        reason: this.data.reason,
        imageFileID: this.data.imageFileID
      });
      wx.showToast({ title: '建议已提交', icon: 'success' });
      this.setData({ name: '', description: '', reason: '', imageFileID: '' });
      await this.loadAll();
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ submitting: false });
    }
  }
});
