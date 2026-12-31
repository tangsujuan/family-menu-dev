const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');
const { uploadAvatar } = require('../../utils/image.js');

Page({
  data: {
    user: null,
    familyName: '',
    nickname: '',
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

  /** chooseAvatar 回调：上传微信头像并落库 */
  async onChooseAvatar(e) {
    const filePath = e.detail && e.detail.avatarUrl;
    if (!filePath || this.data.saving) return;
    this.setData({ saving: true });
    wx.showLoading({ title: '上传头像' });
    try {
      const fileID = await uploadAvatar(filePath);
      await call('userLogin', 'updateProfile', { avatarUrl: fileID });
      const user = await app.refreshUser();
      this.setData({ user });
      wx.showToast({ title: '头像已更新', icon: 'success' });
    } catch (err) {
      toastError(err);
    } finally {
      wx.hideLoading();
      this.setData({ saving: false });
    }
  },

  async onNicknameBlur(e) {
    const nickname = String((e.detail && e.detail.value) || '').trim();
    this.setData({ nickname });
    await this.saveNickname(nickname);
  },

  async onSaveNickname() {
    await this.saveNickname(String(this.data.nickname || '').trim());
  },

  async saveNickname(nickname) {
    if (!nickname || this.data.saving) return;
    if (this.data.user && nickname === this.data.user.nickname) return;
    this.setData({ saving: true });
    try {
      await call('userLogin', 'updateProfile', { nickname });
      const user = await app.refreshUser();
      this.setData({ user, nickname: user.nickname || nickname });
      wx.showToast({ title: '昵称已保存', icon: 'success' });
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
