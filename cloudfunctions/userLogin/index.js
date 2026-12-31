/**
 * userLogin：静默登录
 * - 创建者首次打开自动绑定并锁定 family_config.creatorOpenid
 * - 返回角色与四餐窗口，绝不返回 inviteCode / creatorOpenid / 全员 openid
 */
const { cloud, db, getBeijingNow, getConfig } = require('./auth.js');

exports.main = async () => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) throw new Error('未获取到微信身份');

  const config = await getConfig();
  if (!config) throw new Error('家庭配置未初始化，请先写入 family_config.default');

  let creatorOpenid = (config.creatorOpenid || '').trim();
  const now = getBeijingNow();

  // 首次绑定创建者：条件更新防止并发下多个微信同时抢绑
  if (!creatorOpenid) {
    const res = await db.collection('family_config')
      .where({ _id: 'default', creatorOpenid: '' })
      .update({
        data: {
          creatorOpenid: OPENID,
          updatedAt: db.serverDate()
        }
      });
    if (res.stats.updated === 1) {
      creatorOpenid = OPENID;
    } else {
      const fresh = await getConfig();
      creatorOpenid = (fresh && fresh.creatorOpenid) || '';
    }
  }

  const { data } = await db.collection('users')
    .where({ openid: OPENID })
    .limit(1).get();

  let user = data[0];
  const isCreator = creatorOpenid === OPENID;

  if (!user) {
    const doc = {
      openid: OPENID,
      role: isCreator ? 'creator' : 'member',
      status: isCreator ? 'active' : 'unauthorized',
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
      lastLoginAt: db.serverDate()
    };
    const added = await db.collection('users').add({ data: doc });
    user = Object.assign({ _id: added._id }, doc);
  } else {
    const patch = { lastLoginAt: db.serverDate(), updatedAt: db.serverDate() };
    if (isCreator && (user.role !== 'creator' || user.status !== 'active')) {
      patch.role = 'creator';
      patch.status = 'active';
    }
    await db.collection('users').doc(user._id).update({ data: patch });
    user = Object.assign({}, user, patch);
  }

  return {
    code: 0,
    data: {
      role: user.role,
      status: user.status,
      nickname: user.nickname || '',
      avatarUrl: user.avatarUrl || '',
      familyName: config.familyName || '田螺老王子的饭桌',
      mealWindows: config.mealWindows || [],
      serverDate: now.date
    }
  };
};
