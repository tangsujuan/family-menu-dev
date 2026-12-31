/**
 * dishService：菜品库与成员投稿审核
 * - 成员：只能看 active 菜品、提交投稿（进入 pending_review）、看自己的投稿
 * - 创建者：可查看全部状态、直接新建（active）、编辑、上下架、审核、删除
 */
const { db, requireActiveUser, requireCreator } = require('./auth.js');

const CATEGORIES = ['荤菜', '素菜', '汤羹', '主食', '其他'];

function str(v) {
  return String(v == null ? '' : v).trim();
}

function splitList(v, max) {
  let arr = [];
  if (Array.isArray(v)) arr = v.map(str);
  else if (typeof v === 'string') arr = v.split(/[、,，;；\n]+/).map(str);
  return arr.filter(Boolean).slice(0, max);
}

function splitSteps(v) {
  let arr = [];
  if (Array.isArray(v)) arr = v.map(str);
  else if (typeof v === 'string') arr = v.split(/[\r\n]+/).map(str);
  return arr.filter(Boolean).slice(0, 30);
}

function buildDishPayload(event) {
  const name = str(event.name);
  if (!name) throw new Error('请填写菜品名称');
  if (name.length > 30) throw new Error('菜品名称最多 30 个字');
  const imageFileID = str(event.imageFileID);
  if (!imageFileID) throw new Error('请先上传一张菜品图片');
  const steps = splitSteps(event.steps);
  if (!steps.length) throw new Error('请至少填写 1 步做法');
  const category = CATEGORIES.indexOf(str(event.category)) >= 0 ? str(event.category) : '其他';
  const cook = Math.round(Number(event.cookTime) || 0);
  return {
    name,
    category,
    imageFileID,
    ingredients: splitList(event.ingredients, 30),
    steps,
    cookTime: cook > 0 ? Math.min(cook, 600) : 0,
    tags: splitList(event.tags, 10)
  };
}

async function getDishDoc(dishId) {
  const id = str(dishId);
  if (!id) throw new Error('缺少菜品 ID');
  try {
    const { data } = await db.collection('dishes').doc(id).get();
    return data;
  } catch (e) {
    throw new Error('菜品不存在或已删除');
  }
}

async function listDishes(event) {
  const { user } = await requireActiveUser();
  const where = {};
  if (user.role === 'creator') {
    const status = str(event.status);
    if (status) where.status = status;
  } else {
    where.status = 'active';
  }
  const category = str(event.category);
  if (category) where.category = category;

  let query = db.collection('dishes');
  if (Object.keys(where).length) query = query.where(where);
  const { data } = await query.orderBy('createdAt', 'desc').limit(100).get();
  return { list: data };
}

async function getDish(event) {
  const { openid, user } = await requireActiveUser();
  const dish = await getDishDoc(event.dishId);
  const isCreator = user.role === 'creator';
  if (!isCreator && dish.status !== 'active' && dish.createdBy !== openid) {
    throw new Error('菜品不存在或未上架');
  }
  return { dish };
}

async function createDish(event) {
  const { openid, user } = await requireActiveUser();
  const payload = buildDishPayload(event);
  const isCreator = user.role === 'creator';
  const doc = Object.assign({}, payload, {
    status: isCreator ? 'active' : 'pending_review',
    source: isCreator ? 'creator' : 'member',
    createdBy: openid,
    createdAt: db.serverDate(),
    updatedAt: db.serverDate()
  });
  const res = await db.collection('dishes').add({ data: doc });
  return { _id: res._id, status: doc.status };
}

async function updateDish(event) {
  await requireCreator();
  const dish = await getDishDoc(event.dishId);
  const payload = buildDishPayload(event);
  await db.collection('dishes').doc(dish._id).update({
    data: Object.assign({}, payload, { updatedAt: db.serverDate() })
  });
  return { updated: true };
}

async function reviewDish(event) {
  const { openid } = await requireCreator();
  const dish = await getDishDoc(event.dishId);
  if (dish.status !== 'pending_review') throw new Error('该菜品不在待审核状态');
  const approve = !!event.approve;
  const note = str(event.note);
  if (!approve && !note) throw new Error('驳回时请填写原因');
  await db.collection('dishes').doc(dish._id).update({
    data: {
      status: approve ? 'active' : 'rejected',
      reviewNote: approve ? '' : note.slice(0, 100),
      reviewedBy: openid,
      reviewedAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  });
  return { status: approve ? 'active' : 'rejected' };
}

async function setDishStatus(event) {
  await requireCreator();
  const dish = await getDishDoc(event.dishId);
  const status = str(event.status);
  if (['active', 'off_shelf'].indexOf(status) < 0) throw new Error('不支持的菜品状态');
  await db.collection('dishes').doc(dish._id).update({
    data: { status, updatedAt: db.serverDate() }
  });
  return { status };
}

async function removeDish(event) {
  await requireCreator();
  const dish = await getDishDoc(event.dishId);
  await db.collection('dishes').doc(dish._id).remove();
  return { removed: true };
}

async function mySubmissions() {
  const { openid } = await requireActiveUser();
  const { data } = await db.collection('dishes')
    .where({ createdBy: openid })
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get();
  return { list: data };
}

async function stats() {
  await requireCreator();
  const active = await db.collection('dishes').where({ status: 'active' }).count();
  const pending = await db.collection('dishes').where({ status: 'pending_review' }).count();
  return { activeDishes: active.total, pendingDishes: pending.total };
}

exports.main = async (event = {}) => {
  switch (event.action) {
    case 'listDishes':
      return { code: 0, data: await listDishes(event) };
    case 'getDish':
      return { code: 0, data: await getDish(event) };
    case 'createDish':
      return { code: 0, data: await createDish(event) };
    case 'updateDish':
      return { code: 0, data: await updateDish(event) };
    case 'reviewDish':
      return { code: 0, data: await reviewDish(event) };
    case 'setDishStatus':
      return { code: 0, data: await setDishStatus(event) };
    case 'removeDish':
      return { code: 0, data: await removeDish(event) };
    case 'mySubmissions':
      return { code: 0, data: await mySubmissions() };
    case 'stats':
      return { code: 0, data: await stats() };
    default:
      throw new Error('未知的 dishService action: ' + event.action);
  }
};
