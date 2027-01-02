/**
 * orderService：四餐报菜与已点菜肴汇总
 * - submit：active 成员在菜单窗口内报菜（一人一餐次一条，覆盖更新；items 为空表示撤销）
 * - myOrders：成员查看自己指定日期的报菜
 * - summary：创建者按日期/餐次汇总已点菜肴，附菜品做法与点餐人清单
 * 时间口径：全部按北京时间（UTC+8），不依赖宿主时区
 */
const { db, getBeijingNow, requireActiveUser, requireCreator } = require('./auth.js');

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'midnight'];

function str(v) {
  return String(v == null ? '' : v).trim();
}

function toMs(v) {
  if (!v) return 0;
  const d = v instanceof Date ? v : new Date(v.$date || v);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

/** 规范化报菜明细：同菜品合并数量，限制份数与备注长度 */
function normalizeItems(raw) {
  if (!Array.isArray(raw)) throw new Error('报菜明细格式不正确');
  if (raw.length > 20) throw new Error('单餐最多报 20 道菜');
  const map = new Map();
  for (const it of raw) {
    const dishId = str(it && it.dishId);
    if (!dishId) throw new Error('报菜明细缺少菜品 ID');
    const qty = Number(it && it.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 9) throw new Error('每道菜份数需为 1～9 的整数');
    const remark = str(it && it.remark).slice(0, 50);
    const prev = map.get(dishId);
    if (prev) {
      prev.quantity = Math.min(9, prev.quantity + qty);
      if (remark && !prev.remark) prev.remark = remark;
    } else {
      map.set(dishId, { dishId, quantity: qty, remark });
    }
  }
  return Array.from(map.values());
}

async function submit(event) {
  const { openid, user } = await requireActiveUser();
  const date = str(event.date) || getBeijingNow().date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('日期格式应为 YYYY-MM-DD');
  const mealType = str(event.mealType);
  if (MEAL_TYPES.indexOf(mealType) < 0) throw new Error('餐次不正确');

  const { data: menus } = await db.collection('menus')
    .where({ date, mealType })
    .limit(1).get();
  const menu = menus[0];
  if (!menu) throw new Error('该餐次尚未发布菜单');
  if (menu.status === 'closed' || menu.confirmed) {
    throw new Error(menu.confirmed ? '本餐报菜已确认截单，无法报菜或修改' : '本餐报菜已截单，无法修改');
  }

  const nowMs = Date.now();
  const startMs = toMs(menu.orderWindowStart);
  const endMs = toMs(menu.orderDeadline);
  if (startMs && nowMs < startMs) throw new Error('报菜尚未开始，请稍后再试');
  if (endMs && nowMs > endMs) throw new Error('报菜已截止，无法修改');

  const items = normalizeItems(event.items);
  const menuDishIds = Array.isArray(menu.dishIds) ? menu.dishIds.map(str) : [];
  if (items.length) {
    const _ = db.command;
    const requested = items.map((i) => i.dishId);
    const unknown = requested.filter((id) => menuDishIds.indexOf(id) < 0);
    if (unknown.length) throw new Error('所选菜品不在本餐菜单中，请刷新后重试');
    const { data: dishDocs } = await db.collection('dishes')
      .where({ _id: _.in(requested), status: 'active' })
      .limit(50).get();
    if (dishDocs.length !== requested.length) throw new Error('所选菜品已下架，请刷新后重试');
    const nameById = new Map(dishDocs.map((d) => [d._id, d.name || '']));
    for (const it of items) it.dishName = nameById.get(it.dishId) || '';
  }

  const patch = {
    date,
    mealType,
    menuId: menu._id,
    openid,
    userId: user._id,
    nickname: user.nickname || '',
    avatarUrl: user.avatarUrl || '',
    items,
    status: items.length ? 'active' : 'cancelled',
    updatedAt: db.serverDate()
  };

  const { data: existing } = await db.collection('orders')
    .where({ date, mealType, openid })
    .limit(1).get();

  if (existing.length) {
    await db.collection('orders').doc(existing[0]._id).update({ data: patch });
    return { _id: existing[0]._id, updated: true, status: patch.status, itemCount: items.length };
  }
  const added = await db.collection('orders').add({
    data: Object.assign({ createdAt: db.serverDate() }, patch)
  });
  return { _id: added._id, updated: false, status: patch.status, itemCount: items.length };
}

async function myOrders(event) {
  const { openid } = await requireActiveUser();
  const date = str(event.date) || getBeijingNow().date;
  const { data } = await db.collection('orders')
    .where({ date, openid, status: 'active' })
    .limit(10).get();
  return {
    date,
    orders: data.map((o) => ({
      _id: o._id,
      date: o.date,
      mealType: o.mealType,
      menuId: o.menuId,
      items: o.items || [],
      createdAt: toMs(o.createdAt),
      updatedAt: toMs(o.updatedAt)
    }))
  };
}

/** 创建者汇总：按菜品聚合份数与点餐人，并附菜品做法信息 */
async function summary(event) {
  await requireCreator();
  const date = str(event.date) || getBeijingNow().date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('日期格式应为 YYYY-MM-DD');
  const mealType = str(event.mealType);
  if (mealType && MEAL_TYPES.indexOf(mealType) < 0) throw new Error('餐次不正确');

  const query = { date, status: 'active' };
  if (mealType) query.mealType = mealType;
  const { data: orders } = await db.collection('orders')
    .where(query)
    .limit(200).get();

  const dishMap = new Map();
  const memberOrders = [];
  for (const o of orders) {
    const name = o.nickname || '家庭成员';
    const items = Array.isArray(o.items) ? o.items : [];
    memberOrders.push({
      _id: o._id,
      openid: o.openid,
      nickname: name,
      avatarUrl: o.avatarUrl || '',
      mealType: o.mealType,
      itemCount: items.reduce((s, i) => s + (Number(i.quantity) || 0), 0),
      items: items.map((i) => ({ dishId: i.dishId, dishName: i.dishName || '', quantity: Number(i.quantity) || 0, remark: i.remark || '' })),
      updatedAt: toMs(o.updatedAt)
    });
    for (const it of items) {
      const id = str(it.dishId);
      const qty = Number(it.quantity) || 0;
      if (!id || qty <= 0) continue;
      let entry = dishMap.get(id);
      if (!entry) {
        entry = { dishId: id, dishName: it.dishName || '', totalQuantity: 0, orderers: [] };
        dishMap.set(id, entry);
      }
      if (!entry.dishName && it.dishName) entry.dishName = it.dishName;
      entry.totalQuantity += qty;
      entry.orderers.push({ nickname: name, mealType: o.mealType, quantity: qty, remark: it.remark || '' });
    }
  }

  // 批量补齐菜品做法与图片（云函数管理员权限，读 dishes 集合）
  const dishIds = Array.from(dishMap.keys());
  if (dishIds.length) {
    const _ = db.command;
    const { data: dishDocs } = await db.collection('dishes')
      .where({ _id: _.in(dishIds) })
      .limit(100).get();
    const byId = new Map(dishDocs.map((d) => [d._id, d]));
    for (const entry of dishMap.values()) {
      const d = byId.get(entry.dishId);
      if (!d) continue;
      entry.dishName = d.name || entry.dishName;
      entry.imageFileID = d.imageFileID || '';
      entry.category = d.category || '';
      entry.ingredients = Array.isArray(d.ingredients) ? d.ingredients : [];
      entry.steps = Array.isArray(d.steps) ? d.steps : [];
      entry.cookTime = d.cookTime == null ? '' : d.cookTime;
    }
  }

  const { data: menus } = await db.collection('menus')
    .where({ date, status: 'closed' })
    .limit(20).get();
  const closedMeals = menus.map((m) => m.mealType);
  const confirmedMeals = menus.filter((m) => m.confirmed).map((m) => m.mealType);

  const dishes = Array.from(dishMap.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);
  memberOrders.sort((a, b) => b.updatedAt - a.updatedAt);
  return {
    date,
    mealType: mealType || 'all',
    dishes,
    memberOrders,
    closedMeals,
    confirmedMeals,
    totalOrders: memberOrders.length,
    totalQuantity: dishes.reduce((s, d) => s + d.totalQuantity, 0)
  };
}

exports.main = async (event = {}) => {
  switch (event.action) {
    case 'submit':
      return { code: 0, data: await submit(event) };
    case 'myOrders':
      return { code: 0, data: await myOrders(event) };
    case 'summary':
      return { code: 0, data: await summary(event) };
    default:
      throw new Error('未知的 orderService action: ' + event.action);
  }
};
