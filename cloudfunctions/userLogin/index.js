/**
 * userLogin：静默登录
 * - 创建者首次打开自动绑定并锁定 family_config.creatorOpenid
 * - 返回角色与四餐窗口，绝不返回 inviteCode / creatorOpenid / 全员 openid
 */
const { cloud, db, getBeijingNow, getConfig } = require('./auth.js');

/** 更新微信头像与昵称（客户端通过 chooseAvatar + type=nickname 获取后提交） */
async function updateProfile(OPENID, event) {
  const nickname = String(event.nickname || '').trim().slice(0, 30);
  const avatarUrl = String(event.avatarUrl || '').trim().slice(0, 500);
  if (!nickname && !avatarUrl) throw new Error('请先选择头像或填写昵称');

  const patch = { updatedAt: db.serverDate() };
  if (nickname) patch.nickname = nickname;
  if (avatarUrl) {
    if (!/^cloud:\/\//.test(avatarUrl) && !/^https?:\/\//.test(avatarUrl)) {
      throw new Error('头像地址不合法');
    }
    patch.avatarUrl = avatarUrl;
  }

  const res = await db.collection('users').where({ openid: OPENID }).update({ data: patch });
  if (!res.stats || !res.stats.updated) throw new Error('用户记录不存在，请重新进入小程序');

  // 覆盖该用户历史报菜/意见/建议中的旧昵称与头像快照，不再残留「家庭成员」
  const snapshot = {};
  if (nickname) snapshot.nickname = nickname;
  if (avatarUrl) snapshot.avatarUrl = avatarUrl;
  for (const col of ['orders', 'dish_feedback', 'dish_suggestions']) {
    try {
      await db.collection(col).where({ openid: OPENID }).update({ data: snapshot });
    } catch (e) {
      console.error('[updateProfile] 回写快照失败', col, e);
    }
  }

  const { data } = await db.collection('users').where({ openid: OPENID }).limit(1).get();
  return {
    nickname: (data[0] && data[0].nickname) || '',
    avatarUrl: (data[0] && data[0].avatarUrl) || ''
  };
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) throw new Error('未获取到微信身份');

  const config = await getConfig();
  if (!config) throw new Error('家庭配置未初始化，请先写入 family_config.default');

  let creatorOpenid = String(config.creatorOpenid || '').trim();
  const now = getBeijingNow();

  // 首次绑定创建者：空字符串、null、字段缺失都视为未绑定
  if (!creatorOpenid) {
    await db.collection('family_config').doc('default').update({
      data: {
        creatorOpenid: OPENID,
        updatedAt: db.serverDate()
      }
    });
    // 回读一次，并发下以库里最终值为准，避免两个微信号同时被认成创建者
    const fresh = await getConfig();
    creatorOpenid = String((fresh && fresh.creatorOpenid) || '').trim();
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

  if (event.action === 'updateProfile') {
    return { code: 0, data: await updateProfile(OPENID, event) };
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
