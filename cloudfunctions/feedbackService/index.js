/**
 * feedbackService：菜品意见
 * - submit：active 成员对某道菜提意见
 * - myList：成员查看自己提交的意见与创建者回复
 * - list：创建者查看全部意见（可按 status 筛选）
 * - handle：创建者回复并处理/归档意见
 * 身份全部由服务端 cloud.getWXContext().OPENID 判定，昵称与头像取自 users 快照
 */
const { db, requireActiveUser, requireCreator } = require('./auth.js');

const TYPES = ['taste', 'recipe', 'portion', 'other'];
const STATUSES = ['pending', 'handled', 'archived'];

function str(v) {
  return String(v == null ? '' : v).trim();
}

function toMs(v) {
  if (!v) return 0;
  const d = v instanceof Date ? v : new Date(v.$date || v);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function fmt(v) {
  const ms = toMs(v);
  if (!ms) return 0;
  const d = new Date(ms + 8 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function shape(o) {
  return {
    _id: o._id,
    dishId: o.dishId,
    dishName: o.dishName || '',
    openid: o.openid,
    nickname: o.nickname || '家庭成员',
    avatarUrl: o.avatarUrl || '',
    type: o.type || 'other',
    content: o.content || '',
    rating: o.rating == null ? 0 : Number(o.rating),
    status: o.status || 'pending',
    reply: o.reply || '',
    createdAt: toMs(o.createdAt),
    createdAtText: fmt(o.createdAt),
    updatedAt: toMs(o.updatedAt)
  };
}

async function submit(event) {
  const { openid, user } = await requireActiveUser();
  const dishId = str(event.dishId);
  if (!dishId) throw new Error('请选择要评价的菜品');
  const type = str(event.type) || 'taste';
  if (TYPES.indexOf(type) < 0) throw new Error('意见类型不正确');
  const content = str(event.content);
  if (content.length < 2 || content.length > 500) throw new Error('意见内容需为 2～500 字');

  const { data: dishes } = await db.collection('dishes')
    .where({ _id: dishId })
    .limit(1).get();
  if (!dishes.length) throw new Error('菜品不存在或已下架');

  const rating = event.rating == null || event.rating === '' ? 0 : Number(event.rating);
  if (rating && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    throw new Error('评分需为 1～5');
  }

  const doc = {
    dishId,
    dishName: dishes[0].name || '',
    openid,
    userId: user._id,
    nickname: user.nickname || '',
    avatarUrl: user.avatarUrl || '',
    type,
    content,
    rating,
    status: 'pending',
    createdAt: db.serverDate(),
    updatedAt: db.serverDate()
  };
  const added = await db.collection('dish_feedback').add({ data: doc });
  return { _id: added._id, status: 'pending' };
}

async function myList() {
  const { openid } = await requireActiveUser();
  const { data } = await db.collection('dish_feedback')
    .where({ openid })
    .orderBy('createdAt', 'desc')
    .limit(50).get();
  return { list: data.map(shape) };
}

async function list(event) {
  await requireCreator();
  const status = str(event.status);
  const query = {};
  if (status && STATUSES.indexOf(status) >= 0) query.status = status;
  const { data } = await db.collection('dish_feedback')
    .where(query)
    .orderBy('createdAt', 'desc')
    .limit(100).get();
  return { list: data.map(shape) };
}

async function handle(event) {
  const { openid } = await requireCreator();
  const id = str(event.id);
  if (!id) throw new Error('缺少意见记录 ID');
  const status = str(event.status);
  if (STATUSES.indexOf(status) < 0) throw new Error('处理状态不正确');
  const reply = str(event.reply).slice(0, 300);

  await db.collection('dish_feedback').doc(id).update({
    data: {
      status,
      reply,
      handledBy: openid,
      updatedAt: db.serverDate()
    }
  });
  return { updated: true, status };
}

exports.main = async (event = {}) => {
  switch (event.action) {
    case 'submit':
      return { code: 0, data: await submit(event) };
    case 'myList':
      return { code: 0, data: await myList() };
    case 'list':
      return { code: 0, data: await list(event) };
    case 'handle':
      return { code: 0, data: await handle(event) };
    default:
      throw new Error('未知的 feedbackService action: ' + event.action);
  }
};
