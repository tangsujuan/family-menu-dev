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
    viewMode: 'dish',
    isClosed: false,
    isConfirmed: false,
    closing: false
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
        timeText: hhmm(m.updatedAt),
        avatarInitial: (m.nickname || '家').slice(0, 1)
      }));
      const closedMeals = res.closedMeals || [];
      const confirmedMeals = res.confirmedMeals || [];
      const isClosed = this.data.mealType === 'all'
        ? closedMeals.length > 0
        : closedMeals.indexOf(this.data.mealType) >= 0;
      const isConfirmed = this.data.mealType === 'all'
        ? confirmedMeals.length > 0
        : confirmedMeals.indexOf(this.data.mealType) >= 0;
      this.setData({
        dishes,
        memberOrders,
        totalOrders: res.totalOrders || 0,
        totalQuantity: res.totalQuantity || 0,
        isClosed,
        isConfirmed,
        loading: false
      });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  /** 创建者提前确认报菜并截停报菜窗口；确认后家庭成员不可报菜、撤回或修改 */
  onConfirmOrders() {
    if (this.data.closing || this.data.mealType === 'all') return;
    const mealName = MEAL_LABELS[this.data.mealType] || this.data.mealType;
    wx.showModal({
      title: '确认报菜并截停',
      content: `确认 ${this.data.date} ${mealName} 的报菜名单并提前截停报菜？确认后家庭成员不能再报菜、撤回或修改报菜，汇总名单保留。`,
      success: async (res) => {
        if (!res.confirm) return;
        this.setData({ closing: true });
        try {
          const out = await call('dailyClose', 'confirmOrders', {
            date: this.data.date,
            mealType: this.data.mealType
          });
          wx.showToast({
            title: out.alreadyConfirmed ? '本餐已确认' : (out.alreadyClosed ? '本餐已截单' : '已确认并截停'),
            icon: 'success'
          });
          await this.loadSummary();
        } catch (err) {
          toastError(err);
        } finally {
          this.setData({ closing: false });
        }
      }
    });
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
