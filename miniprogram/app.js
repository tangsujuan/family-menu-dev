const { env } = require('./config/env.js');

App({
  globalData: {
    // login 返回：{ role, status, familyName, mealWindows, nickname }
    user: null,
    privacyAgreed: false
  },

  onLaunch() {
    if (!wx.cloud) {
      wx.showModal({
        title: '基础库版本过低',
        content: '请升级微信至最新版本后重试。',
        showCancel: false
      });
      return;
    }
    const options = { traceUser: true };
    if (env) options.env = env;
    wx.cloud.init(options);
  },

  /**
   * 供页面调用的登录入口（避免 onLaunch 与页面渲染竞态）
   * 返回 login 结果；未登记时 status 为 unauthorized，由页面跳转成员登记提示页
   */
  async ensureLogin() {
    if (this.globalData.user && this.globalData.user.status === 'active') {
      return this.globalData.user;
    }
    return this.refreshUser();
  },

  /** 重新拉取登录态（含最新微信头像与昵称），用于资料更新后同步全局缓存 */
  async refreshUser() {
    if (this._loginPromise) return this._loginPromise;
    this._loginPromise = wx.cloud.callFunction({ name: 'userLogin', data: { action: 'login' } })
      .then((res) => {
        const user = res.result && res.result.data;
        if (!user) throw new Error('登录返回数据为空');
        this.globalData.user = user;
        return user;
      })
      .finally(() => {
        this._loginPromise = null;
      });
    return this._loginPromise;
  },

  clearLogin() {
    this.globalData.user = null;
  }
});
