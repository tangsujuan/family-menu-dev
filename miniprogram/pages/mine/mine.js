const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');
const { uploadAvatar } = require('../../utils/image.js');

Page({
  data: {
    user: null,
    familyName: '',
    nickname: '',
    nicknameFocus: false,
    saving: false
  },

  async onShow() {
    try {
      const user = await app.ensureLogin();
      this.setData({
        user,
        familyName: user.familyName || '田螺老王子的饭桌',
        nickname: user.nickname || ''
      });
    } catch (err) {
      toastError(err);
    }
  },

  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value });
  },

  /** 点击头像：选微信头像并上传落库，随后自动拉起昵称输入以使用微信昵称 */
  async onChooseAvatar(e) {
    const filePath = e.detail && e.detail.avatarUrl;
    if (!filePath || this.data.saving) return;
    this.setData({ saving: true });
    wx.showLoading({ title: '更新头像' });
    try {
      const fileID = await uploadAvatar(filePath);
      await call('userLogin', 'updateProfile', { avatarUrl: fileID });
      const user = await app.refreshUser();
      this.setData({ user });
      wx.showToast({ title: '头像已更新', icon: 'success' });
      // 头像选完后自动聚焦昵称框，点键盘上的「使用微信昵称」即可覆盖「家庭成员」
      this.setData({ nicknameFocus: false }, () => this.setData({ nicknameFocus: true }));
    } catch (err) {
      toastError(err);
    } finally {
      wx.hideLoading();
      this.setData({ saving: false });
    }
  },

  /** 昵称输入完成即保存，覆盖默认「家庭成员」 */
  async onNicknameBlur(e) {
    const nickname = String((e.detail && e.detail.value) || '').trim();
    this.setData({ nickname, nicknameFocus: false });
    if (!nickname || this.data.saving) return;
    if (this.data.user && nickname === this.data.user.nickname) return;
    this.setData({ saving: true });
    try {
      await call('userLogin', 'updateProfile', { nickname });
      const user = await app.refreshUser();
      this.setData({ user, nickname: user.nickname || nickname });
      wx.showToast({ title: '昵称已更新', icon: 'success' });
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ saving: false });
    }
  },

  goCreator() {
    if (!this.data.user || this.data.user.role !== 'creator') return;
    wx.navigateTo({ url: '/pagesCreator/dashboard/dashboard' });
  },

  goJoin() {
    wx.navigateTo({ url: '/pages/join/join' });
  }
});
