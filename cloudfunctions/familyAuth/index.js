/**
 * familyAuth：邀请码加入、成员管理
 * - joinByCode：未授权用户凭邀请码自助加入
 * - getMembers / resetInviteCode / removeMember：仅创建者
 */
const { cloud, db, getConfig, requireCreator } = require('./auth.js');

function normalizeCode(code) {
  return String(code || '').trim().toUpperCase();
}

function genInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 排除易混字符 0/O/1/I
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

async function joinByCode(openid, inviteCode) {
  const code = normalizeCode(inviteCode);
  if (!code) throw new Error('请输入家庭邀请码');

  const config = await getConfig();
  if (!config) throw new Error('家庭配置未初始化');
  if (normalizeCode(config.inviteCode) !== code) throw new Error('邀请码不正确，请向创建者确认');

  const { data } = await db.collection('users').where({ openid }).limit(1).get();
  const user = data[0];
  if (user && user.status === 'active') {
    return { role: user.role, status: 'active', alreadyJoined: true };
  }
  if (user && user.status === 'removed') {
    throw new Error('您已被移出家庭，请联系创建者');
  }

  if (user) {
    await db.collection('users').doc(user._id).update({
      data: {
        status: 'active',
        inviteCodeUsed: code,
        updatedAt: db.serverDate()
      }
    });
  } else {
    await db.collection('users').add({
      data: {
        openid,
        role: 'member',
        status: 'active',
        inviteCodeUsed: code,
        createdAt: db.serverDate(),
        updatedAt: db.serverDate(),
        lastLoginAt: db.serverDate()
      }
    });
  }
  return { role: 'member', status: 'active', alreadyJoined: false };
}

async function getMembers() {
  const { openid } = await requireCreator();
  const config = await getConfig();
  const { data } = await db.collection('users')
    .where({ status: 'active' })
    .orderBy('createdAt', 'asc')
    .limit(100)
    .get();
  return {
    inviteCode: config ? config.inviteCode : '',
    currentOpenid: openid,
    members: data.map((m) => ({
      _id: m._id,
      openid: m.openid,
      nickname: m.nickname || '家庭成员',
      avatarUrl: m.avatarUrl || '',
      role: m.role,
      status: m.status,
      createdAt: m.createdAt
    }))
  };
}

async function resetInviteCode() {
  await requireCreator();
  const newCode = genInviteCode();
  await db.collection('family_config').doc('default').update({
    data: {
      inviteCode: newCode,
      inviteCodeUpdatedAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  });
  return { inviteCode: newCode };
}

async function removeMember(memberOpenid) {
  const { openid } = await requireCreator();
  const target = String(memberOpenid || '').trim();
  if (!target) throw new Error('请选择要移除的成员');
  if (target === openid) throw new Error('不能移除创建者本人');
  const res = await db.collection('users')
    .where({ openid: target, status: 'active' })
    .update({ data: { status: 'removed', updatedAt: db.serverDate() } });
  if (!res.stats.updated) throw new Error('未找到该 active 成员');
  return { removed: true };
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) throw new Error('未获取到微信身份');

  switch (event.action) {
    case 'joinByCode':
      return { code: 0, data: await joinByCode(OPENID, event.inviteCode) };
    case 'getMembers':
      return { code: 0, data: await getMembers() };
    case 'resetInviteCode':
      return { code: 0, data: await resetInviteCode() };
    case 'removeMember':
      return { code: 0, data: await removeMember(event.memberOpenid) };
    default:
      throw new Error('未知的 familyAuth action: ' + event.action);
  }
};
