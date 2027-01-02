/**
 * dailyClose：四餐报菜定时关单
 * - 定时触发（config.json，UTC+8，每 30 分钟在 :01 / :31 执行）：
 *   1) 扫描 orderDeadline 已过且 status='published' 的菜单，置为 'closed' 并写 closedAt / 最终统计
 *   2) 将该餐次 status='active' 的报菜记录标记 closed:true / closedAt
 *      （保留 status='active'，确保创建者「已点菜肴」汇总在截单后仍可正常统计）
 * - 人工调用 closeNow：仅创建者可用，供立即截单或测试（无需等到定时触发）
 * - 幂等：重复触发不会重复改写已关闭的菜单；定时触发无 OPENID，不做用户鉴权
 * 时间口径：全部按北京时间（UTC+8），不依赖宿主时区
 */
const { cloud, db, getBeijingNow, requireCreator } = require('./auth.js');

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'midnight'];

function str(v) {
  return String(v == null ? '' : v).trim();
}

function toMs(v) {
  if (!v) return 0;
  const d = v instanceof Date ? v : new Date(v.$date || v);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

/** 时间戳 → 北京时间 YYYY-MM-DD */
function bjDateOf(ms) {
  const d = new Date(ms + 8 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 关闭单个餐次：落菜单最终状态与统计，并给有效报菜打上关单/确认标记 */
async function closeMeal(menu, reason, confirmed) {
  const closedAt = db.serverDate();
  const flag = confirmed ? { confirmed: true, confirmedAt: closedAt } : {};
  const { data: orders } = await db.collection('orders')
    .where({ date: menu.date, mealType: menu.mealType, status: 'active' })
    .limit(500).get();

  let totalQuantity = 0;
  for (const o of orders) {
    const items = Array.isArray(o.items) ? o.items : [];
    for (const it of items) totalQuantity += Number(it && it.quantity) || 0;
    // 逐条更新：兼容文档型与 PostgreSQL 模式，家庭数据量小，无性能压力
    await db.collection('orders').doc(o._id).update({
      data: Object.assign({ closed: true, closedAt, closedReason: reason }, flag)
    });
  }

  await db.collection('menus').doc(menu._id).update({
    data: Object.assign({
      status: 'closed',
      closedAt,
      closedReason: reason,
      closedOrderCount: orders.length,
      closedQuantity: totalQuantity
    }, flag)
  });

  return {
    date: menu.date,
    mealType: menu.mealType,
    closedOrders: orders.length,
    closedQuantity: totalQuantity,
    confirmed: !!confirmed,
    reason
  };
}

/** 定时入口：关闭所有已过截止时间的菜单，顺带清理 7 天前的残留 published 菜单 */
async function runTimer() {
  const now = Date.now();
  const earliest = bjDateOf(now - 7 * 24 * 60 * 60 * 1000);
  const _ = db.command;

  const { data: due } = await db.collection('menus')
    .where({ status: 'published', orderDeadline: _.lte(new Date(now)) })
    .limit(100).get();
  const { data: stale } = await db.collection('menus')
    .where({ status: 'published', date: _.lt(earliest) })
    .limit(100).get();

  const byId = new Map();
  for (const m of due.concat(stale)) {
    if (m && m._id && typeof m.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.date)) {
      byId.set(m._id, m);
    }
  }

  const results = [];
  for (const m of byId.values()) {
    const reason = toMs(m.orderDeadline) && toMs(m.orderDeadline) <= now ? 'deadline' : 'expired';
    results.push(await closeMeal(m, reason));
  }
  return {
    source: 'timer',
    checked: byId.size,
    closed: results.length,
    results
  };
}

/** 创建者主动截单 / 确认报菜：提前关闭指定日期/餐次，确认后成员不可报菜、撤回或修改 */
async function manualClose(event) {
  await requireCreator();
  const date = str(event.date) || getBeijingNow().date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('日期格式应为 YYYY-MM-DD');
  const mealType = str(event.mealType);
  if (MEAL_TYPES.indexOf(mealType) < 0) throw new Error('餐次不正确');

  const confirmed = event.confirm === true || event.action === 'confirmOrders';
  const { data } = await db.collection('menus')
    .where({ date, mealType })
    .limit(1).get();
  const menu = data[0];
  if (!menu) throw new Error('该餐次尚未发布菜单');
  if (menu.status === 'closed') {
    return {
      alreadyClosed: true,
      alreadyConfirmed: !!menu.confirmed,
      confirmed: !!menu.confirmed,
      date,
      mealType,
      closedAt: toMs(menu.closedAt)
    };
  }
  const result = await closeMeal(menu, confirmed ? 'confirmed' : 'manual', confirmed);
  return Object.assign({ alreadyClosed: false, source: confirmed ? 'confirm' : 'manual' }, result);
}

exports.main = async (event = {}) => {
  if (event.action === 'closeNow' || event.action === 'confirmOrders') {
    return { code: 0, data: await manualClose(event) };
  }
  // 定时触发无 OPENID，SOURCE 为 'wx_trigger'；其余入口一律要求创建者身份
  if (cloud.getWXContext().SOURCE !== 'wx_trigger') {
    await requireCreator();
  }
  return { code: 0, data: await runTimer() };
};
