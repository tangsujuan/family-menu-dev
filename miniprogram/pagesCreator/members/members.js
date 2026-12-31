const { call, toastError } = require('../../utils/cloud.js');

function pad(n) {
  return String(n).padStart(2, '0');
}

function fmtDate(v) {
  if (!v) return '';
  const raw = v && v.$date ? v.$date : v;
  const d = raw instanceof Date ? raw : new Date(raw);
  if (isNaN(d.getTime())) return '';
  const bj = new Date(d.getTime() + 8 * 3600 * 1000);
  return `${bj.getUTCFullYear()}-${pad(bj.getUTCMonth() + 1)}-${pad(bj.getUTCDate())}`;
}

Page({
  data: {
    inviteCode: '',
    currentOpenid: '',
    list: []
  },

  onShow() {
    this.loadMembers();
  },

  async loadMembers() {
    try {
      const res = await call('familyAuth', 'getMembers');
      const list = (res.members || []).map((m) => Object.assign({}, m, {
        roleText: m.role === 'creator' ? '创建者' : '使用者',
        createdAtText: fmtDate(m.createdAt)
      }));
      this.setData({
        inviteCode: res.inviteCode || '',
        currentOpenid: res.currentOpenid || '',
        list
      });
    } catch (err) {
      toastError(err);
    }
  },

  onResetCode() {
    wx.showModal({
      title: '重置邀请码',
      content: '重置后旧邀请码立即失效，需要把新码重新发给家人。',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          const out = await call('familyAuth', 'resetInviteCode');
          this.setData({ inviteCode: out.inviteCode });
          wx.showToast({ title: '已重置', icon: 'success' });
        } catch (err) {
          toastError(err);
        }
      }
    });
  },

  onRemove(e) {
    const { openid, name } = e.currentTarget.dataset;
    wx.showModal({
      title: '移除成员',
      content: `移除后「${name}」将无法继续家庭报菜，之后可凭邀请码重新加入。`,
      confirmColor: '#D9534F',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await call('familyAuth', 'removeMember', { memberOpenid: openid });
          wx.showToast({ title: '已移除', icon: 'success' });
          this.loadMembers();
        } catch (err) {
          toastError(err);
        }
      }
    });
  }
});
