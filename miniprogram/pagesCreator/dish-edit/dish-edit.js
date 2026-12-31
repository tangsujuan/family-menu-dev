const { call, toastError } = require('../../utils/cloud.js');
const { pickAndUploadDishImage } = require('../../utils/image.js');

const CATEGORIES = ['荤菜', '素菜', '汤羹', '主食', '其他'];

Page({
  data: {
    dishId: '',
    categories: CATEGORIES,
    categoryIndex: 0,
    uploading: false,
    saving: false,
    form: {
      imageFileID: '',
      name: '',
      ingredientsText: '',
      cookTime: '',
      tagsText: '',
      steps: ['']
    }
  },

  async onLoad(options) {
    const id = options && options.id;
    if (!id) return;
    this.setData({ dishId: id });
    wx.setNavigationBarTitle({ title: '编辑菜品' });
    try {
      const res = await call('dishService', 'getDish', { dishId: id });
      const d = res.dish;
      const idx = CATEGORIES.indexOf(d.category);
      this.setData({
        categoryIndex: idx >= 0 ? idx : CATEGORIES.length - 1,
        form: {
          imageFileID: d.imageFileID || '',
          name: d.name || '',
          ingredientsText: (d.ingredients || []).join('、'),
          cookTime: d.cookTime ? String(d.cookTime) : '',
          tagsText: (d.tags || []).join('、'),
          steps: (d.steps && d.steps.length) ? d.steps : ['']
        }
      });
    } catch (err) {
      toastError(err);
    }
  },

  onInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['form.' + key]: e.detail.value });
  },

  onCategoryChange(e) {
    this.setData({ categoryIndex: Number(e.detail.value) });
  },

  async onPickImage() {
    if (this.data.uploading) return;
    this.setData({ uploading: true });
    try {
      const fileID = await pickAndUploadDishImage();
      if (fileID) this.setData({ 'form.imageFileID': fileID });
    } catch (err) {
      toastError(err);
    } finally {
      this.setData({ uploading: false });
    }
  },

  onStepInput(e) {
    const i = Number(e.currentTarget.dataset.index);
    this.setData({ ['form.steps[' + i + ']']: e.detail.value });
  },

  onAddStep() {
    const steps = this.data.form.steps.concat(['']);
    this.setData({ 'form.steps': steps });
  },

  onRemoveStep(e) {
    const i = Number(e.currentTarget.dataset.index);
    const steps = this.data.form.steps.slice();
    steps.splice(i, 1);
    this.setData({ 'form.steps': steps.length ? steps : [''] });
  },

  async onSave() {
    if (this.data.saving || this.data.uploading) return;
    const f = this.data.form;
    const payload = {
      name: f.name,
      category: CATEGORIES[this.data.categoryIndex],
      imageFileID: f.imageFileID,
      ingredients: f.ingredientsText,
      steps: f.steps,
      cookTime: f.cookTime,
      tags: f.tagsText
    };
    this.setData({ saving: true });
    try {
      if (this.data.dishId) {
        await call('dishService', 'updateDish', Object.assign({ dishId: this.data.dishId }, payload));
      } else {
        await call('dishService', 'createDish', payload);
      }
      wx.showToast({ title: '已保存', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 600);
    } catch (err) {
      toastError(err);
      this.setData({ saving: false });
    }
  }
});
