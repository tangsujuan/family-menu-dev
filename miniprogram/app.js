const { env } = require('./config/env.js');

const CREATOR_TAB_TEXT = {
  1: '菜品库',
  2: '发布菜单、投稿审核'
};
const MEMBER_TAB_TEXT = {
  1: '传菜品',
  2: '提意见'
};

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
      this.applyTabBar(this.globalData.user);
      return this.globalData.user;
    }
    return this.refreshUser();
  },

  /** 按角色切换底部标签栏文案：管理员显示管理入口，成员显示原有入口 */
  applyTabBar(user) {
    const isCreator = user && user.role === 'creator' && user.status === 'active';
    const texts = isCreator ? CREATOR_TAB_TEXT : MEMBER_TAB_TEXT;
    Object.keys(texts).forEach((indexStr) => {
      try {
        wx.setTabBarItem({ index: Number(indexStr), text: texts[indexStr] });
      } catch (e) {
        // 基础库不支持动态标签栏时保留 app.json 默认文案
      }
    });
  },

  /** 重新拉取登录态（含最新微信头像与昵称），用于资料更新后同步全局缓存 */
  async refreshUser() {
    const res = await wx.cloud.callFunction({ name: 'userLogin', data: { action: 'login' } });
    const user = res.result && res.result.data;
    if (!user) throw new Error('登录返回数据为空');
    this.globalData.user = user;
    this.applyTabBar(user);
    return user;
  },

  clearLogin() {
    this.globalData.user = null;
    this.applyTabBar(null);
  }
});
