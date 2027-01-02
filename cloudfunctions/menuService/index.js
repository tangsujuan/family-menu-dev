/**
 * menuService：每日四餐菜单
 * - publishMenu：创建者按 date + mealType 发布/更新菜单（一天一餐次一条）
 * - getMenusByDate：任意 active 成员按日期读取当日菜单
 * 时间口径：入参窗口按北京时间（UTC+8）换算成 Date 存储
 */
const { db, getConfig, getBeijingNow, requireActiveUser, requireCreator } = require('./auth.js');

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'midnight'];

function str(v) {
  return String(v == null ? '' : v).trim();
}

/** 把「日期 + 北京时间 HH:mm」转成 Date（云函数环境时区不可信，显式减 8 小时） */
function toBeijingDate(dateStr, hhmm) {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(dateStr));
  if (!dm) throw new Error('日期格式应为 YYYY-MM-DD');
  const tm = /^(\d{2}):(\d{2})$/.exec(str(hhmm));
  if (!tm) throw new Error('时间格式应为 HH:mm');
  return new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +tm[1] - 8, +tm[2], 0, 0));
}

function getWindow(config, mealType) {
  const list = (config && config.mealWindows) || [];
  const found = list.filter((w) => w && w.mealType === mealType)[0];
  if (!found) throw new Error('餐次配置不存在：' + mealType);
  return found;
}

function toMs(v) {
  if (!v) return 0;
  const d = v instanceof Date ? v : new Date(v.$date || v);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

async function publishMenu(event) {
  const { openid } = await requireCreator();
  const config = await getConfig();
  if (!config) throw new Error('家庭配置未初始化');

  const date = str(event.date) || getBeijingNow().date;
  const mealType = str(event.mealType);
  if (MEAL_TYPES.indexOf(mealType) < 0) throw new Error('餐次不正确');

  const rawIds = Array.isArray(event.dishIds) ? event.dishIds : [];
  const dishIds = Array.from(new Set(rawIds.map(str).filter(Boolean)));
  if (!dishIds.length) throw new Error('请至少选择 1 道菜');
  if (dishIds.length > 20) throw new Error('单餐菜单最多 20 道菜');

  const _ = db.command;
  const checked = await db.collection('dishes')
    .where({ _id: _.in(dishIds), status: 'active' })
    .count();
  if (checked.total !== dishIds.length) throw new Error('所选菜品中包含不存在或未上架的菜品，请刷新后重试');

  const win = getWindow(config, mealType);
  const deadlineHHMM = str(event.deadline) || win.end;
  const startAt = toBeijingDate(date, win.start);
  const deadlineAt = toBeijingDate(date, deadlineHHMM);
  if (deadlineAt.getTime() <= startAt.getTime()) {
    throw new Error('截止时间必须晚于开餐时间 ' + win.start);
  }

  const patch = {
    dishIds,
    note: str(event.note).slice(0, 100),
    orderWindowStart: startAt,
    orderDeadline: deadlineAt,
    status: 'published',
    confirmed: false,
    confirmedAt: null,
    updatedAt: db.serverDate()
  };

  const { data: existing } = await db.collection('menus')
    .where({ date, mealType })
    .limit(1)
    .get();

  if (existing.length) {
    await db.collection('menus').doc(existing[0]._id).update({ data: patch });
    return { _id: existing[0]._id, updated: true };
  }
  const res = await db.collection('menus').add({
    data: Object.assign({ date, mealType, createdBy: openid, createdAt: db.serverDate() }, patch)
  });
  return { _id: res._id, updated: false };
}

async function getMenusByDate(event) {
  await requireActiveUser();
  const date = str(event.date) || getBeijingNow().date;
  const { data } = await db.collection('menus').where({ date }).limit(10).get();
  return {
    date,
    menus: data.map((m) => ({
      _id: m._id,
      date: m.date,
      mealType: m.mealType,
      dishIds: m.dishIds || [],
      note: m.note || '',
      status: m.status || 'published',
      orderWindowStart: toMs(m.orderWindowStart),
      orderDeadline: toMs(m.orderDeadline)
    }))
  };
}

exports.main = async (event = {}) => {
  switch (event.action) {
    case 'publishMenu':
      return { code: 0, data: await publishMenu(event) };
    case 'getMenusByDate':
      return { code: 0, data: await getMenusByDate(event) };
    default:
      throw new Error('未知的 menuService action: ' + event.action);
  }
};
