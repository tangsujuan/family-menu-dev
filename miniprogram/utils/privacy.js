/**
 * 隐私合规辅助
 * 仅使用微信 OPENID 与用户主动填写的内容，不采集手机号、位置等敏感信息。
 * 具体接口能力以微信官方最新文档为准，低版本用 canIUse 降级。
 */
const STORAGE_KEY = 'family_menu_privacy_agreed';

function hasAgreed() {
  return !!wx.getStorageSync(STORAGE_KEY);
}

function markAgreed() {
  wx.setStorageSync(STORAGE_KEY, true);
}

function getPrivacySetting() {
  return new Promise((resolve) => {
    if (!wx.canIUse('getPrivacySetting')) {
      resolve({ needPrivacyAuthorization: false });
      return;
    }
    wx.getPrivacySetting({
      success: (res) => resolve(res),
      fail: () => resolve({ needPrivacyAuthorization: false })
    });
  });
}

function requirePrivacyAuthorize() {
  return new Promise((resolve) => {
    if (!wx.canIUse('requirePrivacyAuthorize')) {
      resolve(true);
      return;
    }
    wx.requirePrivacyAuthorize({
      success: () => resolve(true),
      fail: () => resolve(false)
    });
  });
}

module.exports = { hasAgreed, markAgreed, getPrivacySetting, requirePrivacyAuthorize };
