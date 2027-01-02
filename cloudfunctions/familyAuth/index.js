/**
 * familyAuth：固定家庭成员名单查询
 * - 名单固定存放在 family_config.default.fixedMembers，wxid 仅作备注，身份以 openid 识别
 * - getMembers：仅创建者可读，返回固定成员及其头像昵称、绑定状态
 */
const { cloud, db, getConfig, requireCreator } = require('./auth.js');

async function getMembers() {
  const { openid } = await requireCreator();
  const config = await getConfig();
  const fixed = Array.isArray(config && config.fixedMembers) ? config.fixedMembers : [];
  const { data: users } = await db.collection('users').limit(100).get();
  const byOpenid = new Map(users.map((u) => [u.openid, u]));

  const members = fixed.map((m, idx) => {
    const boundOpenid = String((m && m.openid) || '').trim();
    const u = byOpenid.get(boundOpenid) || null;
    return {
      _id: `fixed_${idx}`,
      wxid: String((m && m.wxid) || ''),
      role: m && m.role === 'creator' ? 'creator' : 'member',
      bound: !!boundOpenid,
      nickname: (u && u.nickname) || ((m && m.nickname) || ''),
      avatarUrl: (u && u.avatarUrl) || '',
      status: u && u.status === 'active' ? 'active' : 'unbound',
      createdAt: u ? u.createdAt : ''
    };
  });

  return { members, currentOpenid: openid };
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) throw new Error('未获取到微信身份');

  switch (event.action) {
    case 'getMembers':
      return { code: 0, data: await getMembers() };
    default:
      throw new Error('未知的 familyAuth action: ' + event.action);
  }
};
