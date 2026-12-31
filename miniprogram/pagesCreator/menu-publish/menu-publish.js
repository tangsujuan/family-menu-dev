const app = getApp();
const { call, toastError } = require('../../utils/cloud.js');

const DEFAULT_WINDOWS = [
  { mealType: 'breakfast', name: '早餐', start: '06:00', end: '09:30' },
  { mealType: 'lunch', name: '午餐', start: '10:00', end: '11:30' },
  { mealType: 'dinner', name: '晚餐', start: '15:00', end: '17:30' },
  { mealType: 'midnight', name: '宵夜', start: '20:30', end: '21:00' }
];

function pad(n) {
  return String(n).padStart(2, '0');
}

/** 北京时间当天 YYYY-MM-DD（不依赖设备时区） */
function bjToday() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 时间戳 → 北京时间 HH:mm */
function bjHHMM(ms) {
  const d = new Date(Number(ms) + 8 * 3600 * 1000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

Page({
  data: {
    mealTypes: DEFAULT_WINDOWS,
    mealType: 'breakfast',
    win: DEFAULT_WINDOWS[0],
    date: '',
    deadline: '',
    note: '',
    dishes: [],
    existing: null,
    selectedCount: 0,
    saving: false
  },

  async onLoad() {
    let mealWindows = DEFAULT_WINDOWS;
    try {
      const user = await app.ensureLogin();
      if (user.mealWindows && user.mealWindows.length) mealWindows = user.mealWindows;
    } catch (err) {
      toastError(err);
    }
    this.menus = [];
    this.setData({ mealTypes: mealWindows, date: bjToday() }, () => this.initMeal(mealWindows));
  },

  onShow() {
    if (this.data.date) this.loadDay();
  },

  initMeal(windows) {
    // 按当前北京时间选中当前或最近已开始的餐次
    const d = new Date(Date.now() + 8 * 3600 * 1000);
    const now = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    let picked = windows[0];
    windows.forEach((w) => {
      if (w.start <= now) picked = w;
    });
    this.setData({ mealType: picked.mealType, win: picked, deadline: picked.end }, () => this.loadDay());
  },

  async loadDay() {
    const date = this.data.date;
    try {
      const [dishRes, menuRes] = await Promise.all([
        call('dishService', 'listDishes', { status: 'active' }),
        call('menuService', 'getMenusByDate', { date })
      ]);
      this.menus = menuRes.menus || [];
      this.activeDishes = dishRes.list || [];
      this.applyMeal(this.data.mealType);
    } catch (err) {
      toastError(err);
    }
  },

  applyMeal(mealType) {
    const windows = this.data.mealTypes;
    const win = windows.filter((w) => w.mealType === mealType)[0] || windows[0];
    const existing = this.menus.filter((m) => m.mealType === mealType)[0] || null;
    const checkedIds = existing ? existing.dishIds || [] : [];
    const dishes = (this.activeDishes || []).map((d) => Object.assign({}, d, {
      checked: checkedIds.indexOf(d._id) >= 0
    }));
    const deadline = existing && existing.orderDeadline ? bjHHMM(existing.orderDeadline) : win.end;
    this.setData({
      mealType,
      win,
      existing,
      dishes,
      deadline,
      note: existing ? existing.note || '' : '',
      selectedCount: dishes.filter((d) => d.checked).length
    });
  },

  onMeal(e) {
    this.applyMeal(e.currentTarget.dataset.value);
  },

  onDate(e) {
    this.setData({ date: e.detail.value }, () => this.loadDay());
  },

  onDeadline(e) {
    this.setData({ deadline: e.detail.value });
  },

  onNote(e) {
    this.setData({ note: e.detail.value });
  },

  onToggleDish(e) {
    const i = Number(e.currentTarget.dataset.index);
    const dishes = this.data.dishes.slice();
    dishes[i] = Object.assign({}, dishes[i], { checked: !dishes[i].checked });
    this.setData({ dishes, selectedCount: dishes.filter((d) => d.checked).length });
  },

  async onPublish() {
    if (this.data.saving) return;
    const dishIds = this.data.dishes.filter((d) => d.checked).map((d) => d._id);
    if (!dishIds.length) {
      wx.showToast({ title: '请至少选择 1 道菜', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    try {
      const res = await call('menuService', 'publishMenu', {
        date: this.data.date,
        mealType: this.data.mealType,
        dishIds,
        deadline: this.data.deadline,
        note: this.data.note
      });
      wx.showToast({ title: res.updated ? '菜单已更新' : '菜单已发布', icon: 'success' });
      await this.loadDay();
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ saving: false });
    }
  }
});
