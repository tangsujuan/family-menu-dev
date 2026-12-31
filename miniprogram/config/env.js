/**
 * 环境配置
 * - env 留空字符串时，wx.cloud.init 使用默认环境（第一个创建的云开发环境）。
 * - 创建正式环境 family-menu-prod 后，把 env 填成正式环境 ID 再提审。
 * - 云函数统一使用 cloud.DYNAMIC_CURRENT_ENV，无需在此处配置。
 * - 不要把 AppID、密钥等敏感值写进代码仓库。
 */
module.exports = {
  env: '',
  appName: '三菜一汤',
  familyTitle: '田螺老王子的饭桌'
};
