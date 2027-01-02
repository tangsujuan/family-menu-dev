const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');

Page({
  data: {
    inviteCode: '',
    fromShare: false,
    submitting: false
  },

  onLoad(options) {
    const invite = options && options.invite ? decodeURIComponent(options.invite).trim().toUpperCase() : '';
    if (invite) {
      this.setData({ inviteCode: invite, fromShare: true });
    }
  },

  async onSubmit() {
    if (!this.data.fromShare || !this.data.inviteCode || this.data.submitting) return;
    this.setData({ submitting: true });
    try {
      await call('familyAuth', 'joinByCode', { inviteCode: this.data.inviteCode });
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
