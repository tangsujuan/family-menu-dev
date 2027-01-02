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
    currentOpenid: '',
    list: [],
    pending: [],
    hasSlot: false
  },

  onShow() {
    this.loadMembers();
  },

  async loadMembers() {
    try {
      const res = await call('familyAuth', 'getMembers');
      const list = (res.members || []).map((m) => Object.assign({}, m, {
        roleText: m.role === 'creator' ? '管理员' : '家庭成员',
        createdAtText: fmtDate(m.createdAt)
      }));
      this.setData({
        currentOpenid: res.currentOpenid || '',
        list,
        pending: res.pending || [],
        hasSlot: !!res.hasSlot
      });
    } catch (err) {
      toastError(err);
    }
  },

  async onBindMember(e) {
    const openid = e.currentTarget.dataset.openid;
    try {
      await call('familyAuth', 'bindMember', { openid });
      wx.showToast({ title: '已登记为家庭成员', icon: 'success' });
      await this.loadMembers();
    } catch (err) {
      toastError(err);
    }
  }
});
