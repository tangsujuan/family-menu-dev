const app = getApp();
const privacy = require('../../utils/privacy.js');
const { toastError } = require('../../utils/cloud.js');

Page({
  data: {
    showPrivacy: false,
    loading: true,
    user: null,
    familyName: '',
    mealWindows: []
  },

  async onShow() {
    await this.init();
  },

  async init() {
    this.setData({ loading: true });
    const setting = await privacy.getPrivacySetting();
    if (!privacy.hasAgreed() && setting.needPrivacyAuthorization) {
      this.setData({ showPrivacy: true, loading: false });
      return;
    }
    await this.doLogin();
  },

  async onAgreePrivacy() {
    this.setData({ showPrivacy: false });
    await this.doLogin();
  },

  onDisagreePrivacy() {
    wx.showToast({ title: '需同意隐私提示后才能使用家庭报菜功能', icon: 'none' });
  },

  async doLogin() {
    try {
      const user = await app.ensureLogin();
      if (user.status !== 'active') {
        wx.redirectTo({ url: '/pages/join/join' });
        return;
      }
      this.setData({
        user,
        familyName: user.familyName || '田螺老王子的饭桌',
        mealWindows: user.mealWindows || [],
        loading: false
      });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  goJoin() {
    wx.navigateTo({ url: '/pages/join/join' });
  }
});
