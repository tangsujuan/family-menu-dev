const { call, toastError } = require('../../utils/cloud.js');

const MEAL_LABELS = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  midnight: '宵夜',
  all: '全部餐次'
};

function pad(n) {
  return String(n).padStart(2, '0');
}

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
    date: todayBeijing(),
    mealFilters: [
      { mealType: 'all', name: '全部', active: true },
      { mealType: 'breakfast', name: '早餐', active: false },
      { mealType: 'lunch', name: '午餐', active: false },
      { mealType: 'dinner', name: '晚餐', active: false },
      { mealType: 'midnight', name: '宵夜', active: false }
    ],
    mealType: 'all',
    loading: false,
    dishes: [],
    memberOrders: [],
    totalOrders: 0,
    totalQuantity: 0,
    expandedId: '',
    viewMode: 'dish'
  },

  onShow() {
    this.loadSummary();
  },

  onDateChange(e) {
    this.setData({ date: e.detail.value, expandedId: '' }, () => this.loadSummary());
  },

  onMealTap(e) {
    const mealType = e.currentTarget.dataset.meal;
    const mealFilters = this.data.mealFilters.map((f) => Object.assign({}, f, {
      active: f.mealType === mealType
    }));
    this.setData({ mealType, mealFilters, expandedId: '' }, () => this.loadSummary());
  },

  onViewMode(e) {
    this.setData({ viewMode: e.currentTarget.dataset.mode });
  },

  async loadSummary() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    try {
      const res = await call('orderService', 'summary', {
        date: this.data.date,
        mealType: this.data.mealType === 'all' ? '' : this.data.mealType
      });
      const dishes = (res.dishes || []).map((d) => Object.assign({}, d, {
        ingredientsText: (d.ingredients || []).join('、'),
        orderers: (d.orderers || []).map((o) => Object.assign({}, o, {
          mealText: MEAL_LABELS[o.mealType] || o.mealType,
          line: `${o.nickname || '家庭成员'} ×${o.quantity}${o.remark ? '（' + o.remark + '）' : ''}`
        }))
      }));
      const memberOrders = (res.memberOrders || []).map((m) => Object.assign({}, m, {
        mealText: MEAL_LABELS[m.mealType] || m.mealType,
        timeText: hhmm(m.updatedAt)
      }));
      this.setData({
        dishes,
        memberOrders,
        totalOrders: res.totalOrders || 0,
        totalQuantity: res.totalQuantity || 0,
        loading: false
      });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  onToggleRecipe(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ expandedId: this.data.expandedId === id ? '' : id });
  },

  onViewDish(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + id });
  }
});
