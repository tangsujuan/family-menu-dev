/**
 * 云函数统一调用封装
 * - 前端不传 openid / role，身份全部由云函数 cloud.getWXContext().OPENID 判定
 * - 统一提取云函数抛出的可读错误
 */
function extractError(err) {
  const msg = (err && (err.errMsg || err.message)) || '操作失败，请稍后重试';
  const m = msg.match(/Error:\s*(.+)$/);
  return m ? m[1].trim() : msg.replace(/^cloud\.callFunction:fail\s*/, '').trim();
}

async function call(name, action, data = {}) {
  try {
    const res = await wx.cloud.callFunction({
      name,
      data: { action, ...data }
    });
    const result = res.result || {};
    if (result.code && result.code !== 0) {
      throw new Error(result.message || '操作失败');
    }
    return result.data !== undefined ? result.data : result;
  } catch (err) {
    throw new Error(extractError(err));
  }
}

function toastError(err, title = '提示') {
  const msg = err instanceof Error ? err.message : extractError(err);
  wx.showToast({ title: msg, icon: 'none', duration: 2500 });
}

module.exports = { call, toastError, extractError };
