const privacy = require('../../utils/privacy.js');

Component({
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '用户隐私保护提示' }
  },
  methods: {
    async onAgree() {
      await privacy.requirePrivacyAuthorize();
      privacy.markAgreed();
      this.triggerEvent('agree');
    },
    onDisagree() {
      this.triggerEvent('disagree');
    },
    onOpenGuide() {
      // 在微信公众平台配置《用户隐私保护指引》后，此处可打开指引详情
      wx.showToast({ title: '请在小程序设置中查看隐私保护指引', icon: 'none' });
    }
  }
});
