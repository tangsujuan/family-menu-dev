/**
 * suggestionService：新菜轻量建议（只提菜名/理由，不上传完整菜谱）
 * - submit：active 成员提交新菜建议（可选参考图 fileID）
 * - myList：成员查看自己的建议与审核结果
 * - list：创建者查看全部建议（可按 status 筛选）
 * - review：创建者采纳/驳回并写审核备注
 * 完整菜品投稿走 dishService.createDish，两者不要混用
 */
const { db, requireActiveUser, requireCreator } = require('./auth.js');

const DECISIONS = ['adopted', 'rejected'];
const STATUSES = ['pending', 'adopted', 'rejected'];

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
    name: o.name || '',
    description: o.description || '',
    reason: o.reason || '',
    imageFileID: o.imageFileID || '',
    openid: o.openid,
    nickname: o.nickname || '家庭成员',
    avatarUrl: o.avatarUrl || '',
    status: o.status || 'pending',
    reviewNote: o.reviewNote || '',
    createdAt: toMs(o.createdAt),
    createdAtText: fmt(o.createdAt),
    reviewedAt: toMs(o.reviewedAt)
  };
}

async function submit(event) {
  const { openid, user } = await requireActiveUser();
  const name = str(event.name);
  if (name.length < 1 || name.length > 30) throw new Error('建议菜名需为 1～30 字');
  const description = str(event.description).slice(0, 300);
  const reason = str(event.reason).slice(0, 200);
  const imageFileID = str(event.imageFileID);
  if (imageFileID && !/^cloud:\/\//.test(imageFileID)) throw new Error('参考图地址不合法');

  const doc = {
    name,
    description,
    reason,
    imageFileID,
    openid,
    userId: user._id,
    nickname: user.nickname || '',
    avatarUrl: user.avatarUrl || '',
    status: 'pending',
    createdAt: db.serverDate(),
    updatedAt: db.serverDate()
  };
  const added = await db.collection('dish_suggestions').add({ data: doc });
  return { _id: added._id, status: 'pending' };
}

async function myList() {
  const { openid } = await requireActiveUser();
  const { data } = await db.collection('dish_suggestions')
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
  const { data } = await db.collection('dish_suggestions')
    .where(query)
    .orderBy('createdAt', 'desc')
    .limit(100).get();
  return { list: data.map(shape) };
}

async function review(event) {
  const { openid } = await requireCreator();
  const id = str(event.id);
  const decision = str(event.decision);
  if (!id) throw new Error('缺少建议记录 ID');
  if (DECISIONS.indexOf(decision) < 0) throw new Error('审核结果不正确');
  const reviewNote = str(event.reviewNote).slice(0, 200);

  await db.collection('dish_suggestions').doc(id).update({
    data: {
      status: decision,
      reviewNote,
      reviewedBy: openid,
      reviewedAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  });
  return { updated: true, status: decision };
}

exports.main = async (event = {}) => {
  switch (event.action) {
    case 'submit':
      return { code: 0, data: await submit(event) };
    case 'myList':
      return { code: 0, data: await myList() };
    case 'list':
      return { code: 0, data: await list(event) };
    case 'review':
      return { code: 0, data: await review(event) };
    default:
      throw new Error('未知的 suggestionService action: ' + event.action);
  }
};
