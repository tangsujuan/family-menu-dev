const app = getApp();
const privacy = require('../../utils/privacy.js');
const { call, toastError } = require('../../utils/cloud.js');

const MEAL_LABELS = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  midnight: '宵夜'
};

function pad(n) {
  return String(n).padStart(2, '0');
}

/** 客户端按 UTC+8 计算北京时间日期，仅用于展示与查询键 */
function todayBeijing() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function hhmm(ms) {
  if (!ms) return '';
  const d = new Date(ms + 8 * 3600 * 1000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

Page({
  data: {
    showPrivacy: false,
    loading: true,
    user: null,
    familyName: '',
    mealWindows: [],
    date: todayBeijing(),
    mealIndex: 0,
    tabs: [],
    menu: null,
    dishes: [],
    windowText: '',
    windowClass: '',
    canSubmit: false,
    submitting: false,
    myItems: [],
    hasOrdered: false,
    canCancel: false
  },

  async onShow() {
    await this.init();
  },

  async init() {
    this.setData({ loading: true });
    const setting = await privacy.getPrivacySetting();
    if (!privacy.hasAgreed() && setting.needPrivacyAuthorization) {
      this.setData({ showPrivacy: true, loading: false });
      return;
    }
    await this.doLogin();
  },

  async onAgreePrivacy() {
    this.setData({ showPrivacy: false });
    await this.doLogin();
  },

  onDisagreePrivacy() {
    wx.showToast({ title: '需同意隐私提示后才能使用家庭报菜功能', icon: 'none' });
  },

  async doLogin() {
    try {
      const user = await app.ensureLogin();
      if (user.status !== 'active') {
        wx.redirectTo({ url: '/pages/join/join' });
        return;
      }
      const windows = (user.mealWindows || []).map((w) => Object.assign({}, w, {
        name: w.name || MEAL_LABELS[w.mealType] || w.mealType
      }));
      this.setData({
        user,
        familyName: user.familyName || '田螺老王子的饭桌',
        mealWindows: windows,
        mealIndex: this.pickMealIndex(windows),
        loading: false
      });
      await this.loadData();
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  /** 默认定位到当前所处的餐次窗口，否则定位第一餐 */
  pickMealIndex(windows) {
    if (!windows || !windows.length) return 0;
    const d = new Date(Date.now() + 8 * 3600 * 1000);
    const now = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    for (let i = 0; i < windows.length; i++) {
      if (now >= windows[i].start && now <= windows[i].end) return i;
    }
    return 0;
  },

  onDateChange(e) {
    this.setData({ date: e.detail.value }, () => this.loadData());
  },

  onTabTap(e) {
    this.setData({ mealIndex: Number(e.currentTarget.dataset.index) }, () => this.compose());
  },

  /** 拉取当日菜单、在架菜品和本人报菜，再按当前餐次组装视图 */
  async loadData() {
    try {
      const [menuRes, dishRes, orderRes] = await Promise.all([
        call('menuService', 'getMenusByDate', { date: this.data.date }),
        call('dishService', 'listDishes'),
        call('orderService', 'myOrders', { date: this.data.date })
      ]);
      this._menus = (menuRes && menuRes.menus) || [];
      this._dishMap = new Map(((dishRes && dishRes.list) || []).map((d) => [d._id, d]));
      this._myOrders = (orderRes && orderRes.orders) || [];
      this.compose();
    } catch (err) {
      toastError(err);
    }
  },

  compose() {
    const tabs = this.data.mealWindows.map((w, i) => Object.assign({}, w, {
      active: i === this.data.mealIndex
    }));
    const current = this.data.mealWindows[this.data.mealIndex];
    const menu = current ? (this._menus || []).filter((m) => m.mealType === current.mealType)[0] : null;
    const myOrder = current ? (this._myOrders || []).filter((o) => o.mealType === current.mealType)[0] : null;
    const myQty = new Map();
    const myRemark = new Map();
    (myOrder ? myOrder.items : []).forEach((it) => {
      myQty.set(it.dishId, Number(it.quantity) || 0);
      if (it.remark) myRemark.set(it.dishId, it.remark);
    });

    const dishes = menu ? (menu.dishIds || []).map((id) => {
      const d = this._dishMap ? this._dishMap.get(id) : null;
      return {
        _id: id,
        name: d ? d.name : '已下架菜品',
        imageFileID: d ? d.imageFileID : '',
        category: d ? d.category : '',
        cookTime: d ? d.cookTime : '',
        quantity: myQty.get(id) || 0,
        remark: myRemark.get(id) || ''
      };
    }).filter((d) => d.name !== '已下架菜品') : [];

    const now = Date.now();
    let windowText = '该餐次尚未发布菜单';
    let windowClass = 'tag-gray';
    let canSubmit = false;
    if (menu) {
      const start = Number(menu.orderWindowStart) || 0;
      const end = Number(menu.orderDeadline) || 0;
      if (menu.status === 'closed' || menu.confirmed) {
        windowText = menu.confirmed
          ? '本餐报菜已确认截单，无法报菜或修改'
          : `本餐已截单${end ? ' · 截止 ' + hhmm(end) : ''}`;
        windowClass = 'tag-red';
      } else if (start && now < start) {
        windowText = `报菜将于 ${hhmm(start)} 开始`;
        windowClass = 'tag-gray';
      } else if (end && now > end) {
        windowText = `报菜已于 ${hhmm(end)} 截止`;
        windowClass = 'tag-red';
      } else {
        windowText = `报菜中 · 截止 ${hhmm(end)}`;
        windowClass = 'tag-green';
        canSubmit = true;
      }
    }

    const myItems = dishes.filter((d) => d.quantity > 0).map((d) => ({
      dishId: d._id,
      dishName: d.name,
      quantity: d.quantity,
      remark: d.remark
    }));
    const selectedTotal = myItems.reduce((s, i) => s + i.quantity, 0);

    this.setData({
      tabs,
      menu,
      dishes,
      windowText,
      windowClass,
      canSubmit,
      myItems,
      selectedTotal,
      hasOrdered: !!myOrder && myOrder.items.length > 0,
      canCancel: canSubmit && !!myOrder && myOrder.items.length > 0
    });
  },

  onQty(e) {
    const { index, delta } = e.currentTarget.dataset;
    const i = Number(index);
    const d = Number(delta);
    const list = this.data.dishes.slice();
    if (!list[i]) return;
    list[i].quantity = Math.max(0, Math.min(9, (Number(list[i].quantity) || 0) + d));
    this.setData({ dishes: list });
  },

  onRemarkInput(e) {
    const i = Number(e.currentTarget.dataset.index);
    this.setData({ [`dishes[${i}].remark`]: e.detail.value.slice(0, 50) });
  },

  onViewDish(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + id });
  },

  async onSubmit() {
    if (this.data.submitting || !this.data.canSubmit) return;
    const current = this.data.mealWindows[this.data.mealIndex];
    if (!current) return;
    const items = this.data.dishes
      .filter((d) => d.quantity > 0)
      .map((d) => ({ dishId: d._id, quantity: d.quantity, remark: d.remark || '' }));
    if (!items.length) {
      wx.showToast({ title: '请至少选择 1 道菜', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      await call('orderService', 'submit', {
        date: this.data.date,
        mealType: current.mealType,
        items
      });
      wx.showToast({ title: '报菜成功', icon: 'success' });
      await this.loadData();
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ submitting: false });
    }
  },

  async onCancelOrder() {
    if (!this.data.canCancel) return;
    const current = this.data.mealWindows[this.data.mealIndex];
    if (!current) return;
    wx.showModal({
      title: '撤销本餐报菜',
      content: '撤销后本次报菜记录作废，窗口内可重新报菜。',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await call('orderService', 'submit', {
            date: this.data.date,
            mealType: current.mealType,
            items: []
          });
          wx.showToast({ title: '已撤销', icon: 'success' });
          await this.loadData();
        } catch (err) {
          toastError(err);
        }
      }
    });
  }
});
