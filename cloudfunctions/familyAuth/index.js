/**
 * familyAuth：微信分享邀请加入、成员管理
 * - joinByCode：未授权用户凭分享卡片携带的邀请令牌加入
 * - getMembers / removeMember：仅创建者
 */
const { cloud, db, getConfig, requireCreator } = require('./auth.js');

function normalizeCode(code) {
  return String(code || '').trim().toUpperCase();
}

async function joinByCode(openid, inviteCode) {
  const code = normalizeCode(inviteCode);
  if (!code) throw new Error('邀请链接无效，请向管理员重新获取');

  const config = await getConfig();
  if (!config) throw new Error('家庭配置未初始化');
  if (normalizeCode(config.inviteCode) !== code) throw new Error('邀请链接已失效，请向管理员重新获取');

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
    case 'removeMember':
      return { code: 0, data: await removeMember(event.memberOpenid) };
    default:
      throw new Error('未知的 familyAuth action: ' + event.action);
  }
};
