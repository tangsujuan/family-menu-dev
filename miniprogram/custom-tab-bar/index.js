const app = getApp();

const TABS = [
  {
    pagePath: '/pages/index/index',
    text: '今日报菜',
    creatorText: '今日报菜',
    iconPath: '/images/tabbar/tab-report.png',
    selectedIconPath: '/images/tabbar/tab-report-active.png'
  },
  {
    pagePath: '/pages/dish-upload/dish-upload',
    text: '传菜品',
    creatorText: '菜品库',
    creatorUrl: '/pagesCreator/dish-list/dish-list',
    iconPath: '/images/tabbar/tab-upload.png',
    selectedIconPath: '/images/tabbar/tab-upload-active.png'
  },
  {
    pagePath: '/pages/suggest/suggest',
    text: '提意见',
    creatorText: '工作台',
    creatorUrl: '/pagesCreator/dashboard/dashboard?mode=menuReview',
    iconPath: '/images/tabbar/tab-feedback.png',
    selectedIconPath: '/images/tabbar/tab-feedback-active.png'
  },
  {
    pagePath: '/pages/mine/mine',
    text: '我的',
    creatorText: '我的',
    iconPath: '/images/tabbar/tab-mine.png',
    selectedIconPath: '/images/tabbar/tab-mine-active.png'
  }
];

Component({
  data: {
    selected: 0,
    isCreator: false,
    list: []
  },

  lifetimes: {
    attached() {
      this.syncSelected();
      this.syncRole();
      if (!app.globalData.user) {
        app.ensureLogin().then(() => this.syncRole()).catch(() => {});
      }
    }
  },

  pageLifetimes: {
    show() {
      this.syncSelected();
      this.syncRole();
    }
  },

  methods: {
    syncRole() {
      const user = app.globalData && app.globalData.user;
      // 登录态未确认前不显示文案，避免管理员先看到「传菜品 / 提意见」再切换
      if (!user) return;
      const isCreator = user.status === 'active' && user.role === 'creator';
      const list = TABS.map((t) => Object.assign({}, t, {
        label: isCreator ? t.creatorText : t.text
      }));
      if (isCreator !== this.data.isCreator || list[1].label !== (this.data.list[1] && this.data.list[1].label)) {
        this.setData({ isCreator, list });
      }
    },

    syncSelected() {
      const pages = getCurrentPages();
      const route = pages.length ? '/' + pages[pages.length - 1].route : '';
      const idx = TABS.findIndex((t) => t.pagePath === route);
      if (idx >= 0 && idx !== this.data.selected) this.setData({ selected: idx });
    },

    onTap(e) {
      const i = Number(e.currentTarget.dataset.index);
      const user = app.globalData && app.globalData.user;
      if (!user) {
        app.ensureLogin().then(() => this.handleTap(i)).catch(() => this.handleTap(i));
        return;
      }
      this.handleTap(i);
    },

    handleTap(i) {
      const tab = TABS[i];
      if (!tab) return;
      const user = app.globalData && app.globalData.user;
      const isCreator = !!(user && user.status === 'active' && user.role === 'creator');
      // 管理员直接打开管理页面，不切换到原标签页，避免任何闪现
      if (isCreator && tab.creatorUrl) {
        wx.navigateTo({ url: tab.creatorUrl });
        return;
      }
      if (i === this.data.selected) return;
      wx.switchTab({ url: tab.pagePath });
    }
  }
});
