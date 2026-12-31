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

  /**
   * 管理员点击「微信分享邀请家人」后，微信弹出好友选择列表
   * 分享卡片携带邀请令牌，家人点开直接进入加入页，无需手动输码
   */
  onShareAppMessage() {
    const app = getApp();
    const familyName = (app.globalData.user && app.globalData.user.familyName) || '田螺老王子的饭桌';
    return {
      title: `${familyName} · 邀请你一起报菜`,
      path: `/pages/join/join?invite=${encodeURIComponent(this.data.inviteCode || '')}`
    };
  },

  onResetInvite() {
    wx.showModal({
      title: '重置邀请链接',
      content: '重置后已发出的分享卡片立即失效，需要重新分享给家人。',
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
      content: `移除后「${name}」将无法继续家庭报菜，之后需由管理员重新分享邀请。`,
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
