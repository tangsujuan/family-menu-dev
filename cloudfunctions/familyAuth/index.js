/**
 * familyAuth：固定家庭成员名单查询与一键登记
 * - 名单固定存放在 family_config.default.fixedMembers，wxid 仅作备注，身份以 openid 识别
 * - getMembers：仅创建者可读，返回固定成员及其头像昵称、绑定状态、待登记账号
 * - bindMember：仅创建者可调用，把待登记 openid 写入 fixedMembers 中空白的家庭成员槽位
 */
const { cloud, db, getConfig, requireCreator } = require('./auth.js');

function clean(v) {
  return String((v == null ? '' : v)).trim();
}

async function getPending() {
  const { data } = await db.collection('users')
    .where({ status: 'unauthorized' })
    .orderBy('lastLoginAt', 'desc')
    .limit(10)
    .get();
  return data.map((u) => ({
    openid: clean(u.openid),
    lastLoginAt: u.lastLoginAt || ''
  })).filter((p) => p.openid);
}

async function getMembers() {
  const { openid } = await requireCreator();
  const config = await getConfig();
  const fixed = Array.isArray(config && config.fixedMembers) ? config.fixedMembers : [];
  const { data: users } = await db.collection('users').limit(100).get();
  const byOpenid = new Map(users.map((u) => [u.openid, u]));
  const boundSet = new Set(fixed.map((m) => clean(m && m.openid)).filter(Boolean));

  const members = fixed.map((m, idx) => {
    const boundOpenid = clean(m && m.openid);
    const u = byOpenid.get(boundOpenid) || null;
    return {
      _id: `fixed_${idx}`,
      wxid: clean(m && m.wxid),
      role: m && m.role === 'creator' ? 'creator' : 'member',
      bound: !!boundOpenid,
      nickname: (u && u.nickname) || ((m && m.nickname) || ''),
      avatarUrl: (u && u.avatarUrl) || '',
      status: u && u.status === 'active' ? 'active' : 'unbound',
      createdAt: u ? u.createdAt : ''
    };
  });

  const pending = (await getPending()).filter((p) => !boundSet.has(p.openid));
  const activeSet = new Set(users.filter((u) => u.status === 'active').map((u) => u.openid));
  const hasSlot = fixed.some((m) => m && m.role !== 'creator'
    && (!clean(m.openid) || !activeSet.has(clean(m.openid))));

  return { members, pending, hasSlot, currentOpenid: openid };
}

async function bindMember(event) {
  await requireCreator();
  const config = await getConfig();
  const fixed = Array.isArray(config && config.fixedMembers) ? config.fixedMembers : [];
  const boundSet = new Set(fixed.map((m) => clean(m && m.openid)).filter(Boolean));

  let targetOpenid = clean(event.openid);
  if (!targetOpenid) {
    const pending = await getPending();
    targetOpenid = pending.map((p) => p.openid).filter((oid) => !boundSet.has(oid))[0] || '';
  }
  if (!targetOpenid) throw new Error('没有待登记的微信账号，请先用家人微信打开一次小程序');
  if (boundSet.has(targetOpenid)) throw new Error('该微信已在固定名单中，无需重复登记');

  const { data: users } = await db.collection('users').limit(100).get();
  const activeSet = new Set(users.filter((u) => u.status === 'active').map((u) => u.openid));
  let idx = fixed.findIndex((m) => m && m.role !== 'creator' && !clean(m.openid));
  if (idx < 0) idx = fixed.findIndex((m) => m && m.role !== 'creator' && !activeSet.has(clean(m.openid)));
  if (idx < 0) throw new Error('家庭成员名额已满，请在数据库 family_config.default.fixedMembers 中调整');

  const slot = fixed[idx];
  fixed[idx] = Object.assign({}, slot, { openid: targetOpenid });
  await db.collection('family_config').doc('default').update({
    data: { fixedMembers: fixed, updatedAt: db.serverDate() }
  });

  const { data: targetUsers } = await db.collection('users').where({ openid: targetOpenid }).limit(1).get();
  if (targetUsers.length) {
    await db.collection('users').doc(targetUsers[0]._id).update({
      data: {
        status: 'active',
        role: 'member',
        wxid: clean(slot.wxid),
        updatedAt: db.serverDate()
      }
    });
  }

  return { wxid: clean(slot.wxid), openid: targetOpenid };
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) throw new Error('未获取到微信身份');

  switch (event.action) {
    case 'getMembers':
      return { code: 0, data: await getMembers() };
    case 'bindMember':
      return { code: 0, data: await bindMember(event) };
    default:
      throw new Error('未知的 familyAuth action: ' + event.action);
  }
};
