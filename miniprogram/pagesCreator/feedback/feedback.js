const { call, toastError } = require('../../utils/cloud.js');

const TYPE_TEXT = { taste: '口味', recipe: '做法', portion: '份量', other: '其他' };
const STATUS_TEXT = {
  pending: '待处理', handled: '已回复', archived: '已归档',
  adopted: '已采纳', rejected: '未采纳'
};

const FB_FILTERS = [
  { value: '', label: '全部' },
  { value: 'pending', label: '待处理' },
  { value: 'handled', label: '已回复' },
  { value: 'archived', label: '已归档' }
];
const SG_FILTERS = [
  { value: '', label: '全部' },
  { value: 'pending', label: '待处理' },
  { value: 'adopted', label: '已采纳' },
  { value: 'rejected', label: '未采纳' }
];

function decorate(item) {
  return Object.assign({}, item, {
    typeText: TYPE_TEXT[item.type] || '其他',
    statusText: STATUS_TEXT[item.status] || item.status || '待处理',
    avatarInitial: (item.nickname || '家').slice(0, 1),
    stars: item.rating ? '★'.repeat(item.rating) + '☆'.repeat(5 - item.rating) : ''
  });
}

Page({
  data: {
    tab: 'feedback',
    fbFilters: FB_FILTERS,
    sgFilters: SG_FILTERS,
    fbStatus: '',
    sgStatus: '',
    feedbackList: [],
    suggestionList: [],
    loading: false
  },

  onShow() {
    this.loadAll();
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  onFbFilter(e) {
    this.setData({ fbStatus: e.currentTarget.dataset.value }, () => this.loadFeedback());
  },

  onSgFilter(e) {
    this.setData({ sgStatus: e.currentTarget.dataset.value }, () => this.loadSuggestions());
  },

  async loadAll() {
    await Promise.all([this.loadFeedback(), this.loadSuggestions()]);
  },

  async loadFeedback() {
    this.setData({ loading: true });
    try {
      const res = await call('feedbackService', 'list', { status: this.data.fbStatus });
      this.setData({ feedbackList: (res.list || []).map(decorate), loading: false });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  async loadSuggestions() {
    this.setData({ loading: true });
    try {
      const res = await call('suggestionService', 'list', { status: this.data.sgStatus });
      this.setData({ suggestionList: (res.list || []).map(decorate), loading: false });
    } catch (err) {
      this.setData({ loading: false });
      toastError(err);
    }
  },

  /** 回复并标记已处理 */
  onReply(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.showModal({
      title: `回复「${name}」的菜品意见`,
      editable: true,
      placeholderText: '输入回复内容（可选）',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await call('feedbackService', 'handle', {
            id,
            status: 'handled',
            reply: res.content || ''
          });
          wx.showToast({ title: '已回复', icon: 'success' });
          await this.loadFeedback();
        } catch (err) {
          toastError(err);
        }
      }
    });
  },

  onArchive(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '归档意见',
      content: '归档后仍可在「全部」中查看，不再显示为待处理。',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await call('feedbackService', 'handle', { id, status: 'archived' });
          wx.showToast({ title: '已归档', icon: 'success' });
          await this.loadFeedback();
        } catch (err) {
          toastError(err);
        }
      }
    });
  },

  onReview(e) {
    const { id, decision, name } = e.currentTarget.dataset;
    const isAdopt = decision === 'adopted';
    wx.showModal({
      title: isAdopt ? `采纳「${name}」的建议` : `驳回「${name}」的建议`,
      editable: true,
      placeholderText: isAdopt ? '备注，例如：已加入菜品库' : '驳回理由（可选）',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await call('suggestionService', 'review', {
            id,
            decision,
            reviewNote: res.content || ''
          });
          wx.showToast({ title: isAdopt ? '已采纳' : '已驳回', icon: 'success' });
          await this.loadSuggestions();
        } catch (err) {
          toastError(err);
        }
      }
    });
  }
});
