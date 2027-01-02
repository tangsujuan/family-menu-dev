/**
 * userLogin：固定家庭成员名单登录
 * - 身份以 family_config.default.fixedMembers 中的 openid 为准；wxid 仅作备注（小程序无法读取 wxid）
 * - 未登记的 openid 一律返回 status=unauthorized，并在 users 留一条记录便于控制台采集 openid
 * - 返回角色与四餐窗口，绝不返回 fixedMembers / creatorOpenid / 全员 openid
 */
const { cloud, db, getBeijingNow, getConfig } = require('./auth.js');

/** 更新微信头像与昵称（客户端通过 chooseAvatar + type=nickname 获取后提交） */
async function updateProfile(OPENID, event) {
  const nickname = String(event.nickname || '').trim().slice(0, 30);
  const avatarUrl = String(event.avatarUrl || '').trim().slice(0, 500);
  if (!nickname && !avatarUrl) throw new Error('请先选择头像或填写昵称');

  const { data: allowed } = await db.collection('users')
    .where({ openid: OPENID, status: 'active' })
    .limit(1).get();
  if (!allowed.length) throw new Error('此微信号未登记为家庭成员');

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

  const fixed = Array.isArray(config.fixedMembers) ? config.fixedMembers : [];
  const matched = fixed.filter((m) => String((m && m.openid) || '').trim() === OPENID)[0];
  const isCreator = !!matched && matched.role === 'creator';
  const bound = !!matched;
  const now = getBeijingNow();

  const { data } = await db.collection('users').where({ openid: OPENID }).limit(1).get();
  let user = data[0];

  if (!user) {
    const doc = {
      openid: OPENID,
      wxid: matched ? String(matched.wxid || '') : '',
      role: isCreator ? 'creator' : 'member',
      status: bound ? 'active' : 'unauthorized',
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
      lastLoginAt: db.serverDate()
    };
    const added = await db.collection('users').add({ data: doc });
    user = Object.assign({ _id: added._id }, doc);
  } else {
    const patch = { lastLoginAt: db.serverDate(), updatedAt: db.serverDate() };
    if (bound) {
      patch.status = 'active';
      patch.role = isCreator ? 'creator' : 'member';
      if (matched.wxid) patch.wxid = String(matched.wxid);
    }
    await db.collection('users').doc(user._id).update({ data: patch });
    user = Object.assign({}, user, patch);
  }

  if (event.action === 'updateProfile') {
    return { code: 0, data: await updateProfile(OPENID, event) };
  }

  const payload = {
    role: user.role,
    status: user.status,
    nickname: user.nickname || '',
    avatarUrl: user.avatarUrl || '',
    familyName: config.familyName || '田螺老王子的饭桌',
    mealWindows: config.mealWindows || [],
    serverDate: now.date
  };
  // 仅未登记时回传当前 openid 与名单绑定进度，便于管理员在控制台一次性核对绑定
  if (!bound) {
    payload.currentOpenid = OPENID;
    payload.fixedTotalCount = fixed.length;
    payload.fixedBoundCount = fixed.filter((m) => String((m && m.openid) || '').trim()).length;
  }

  return { code: 0, data: payload };
};
