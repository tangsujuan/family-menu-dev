/**
 * 云函数通用鉴权与时间工具（每个云函数目录各放一份，独立打包）
 */
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/** 显式按 UTC+8 换算北京时间，不依赖宿主时区 */
function getBeijingNow() {
  const shifted = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`,
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
    weekday: shifted.getUTCDay()
  };
}

async function getConfig() {
  const { data } = await db.collection('family_config').doc('default').get();
  return data || null;
}

async function requireActiveUser() {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) throw new Error('未获取到微信身份');
  const { data } = await db.collection('users')
    .where({ openid: OPENID, status: 'active' })
    .limit(1).get();
  if (!data.length) throw new Error('尚未加入家庭，请通过管理员微信分享邀请加入');
  return { openid: OPENID, user: data[0] };
}

async function requireCreator() {
  const auth = await requireActiveUser();
  if (auth.user.role !== 'creator') throw new Error('仅创建者可操作');
  return auth;
}

module.exports = { cloud, db, getBeijingNow, getConfig, requireActiveUser, requireCreator };
