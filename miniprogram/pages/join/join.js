const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');

Page({
  data: {
    inviteCode: '',
    submitting: false
  },

  onInput(e) {
    this.setData({ inviteCode: e.detail.value.trim().toUpperCase() });
  },

  async onSubmit() {
    const code = this.data.inviteCode;
    if (!code) {
      wx.showToast({ title: '请输入家庭邀请码', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      await call('familyAuth', 'joinByCode', { inviteCode: code });
      app.clearLogin();
      const user = await app.ensureLogin();
      wx.showToast({ title: user.role === 'creator' ? '创建者身份已绑定' : '加入成功', icon: 'success' });
      setTimeout(() => wx.switchTab({ url: '/pages/index/index' }), 600);
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ submitting: false });
    }
  }
});
