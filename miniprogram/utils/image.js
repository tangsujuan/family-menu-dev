/**
 * 图片选择与云存储上传
 * PG 模式云存储路径约定：{storageBucket}/images/dishes/{时间戳}_{随机串}.{ext}
 * 第一段必须是控制台已创建的存储桶名，上传后返回 fileID 直接落库
 */
const { storageBucket } = require('../config/env.js');
function chooseOneImage() {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success(res) {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file || !file.tempFilePath) return reject(new Error('未选择图片'));
        resolve(file.tempFilePath);
      },
      fail(err) {
        if (err && /cancel/.test(err.errMsg || '')) return reject(new Error('__cancel__'));
        reject(new Error('选择图片失败'));
      }
    });
  });
}

async function uploadDishImage(filePath) {
  const m = /\.[a-zA-Z0-9]+$/.exec(filePath);
  const ext = m ? m[0].toLowerCase() : '.jpg';
  const cloudPath = `${storageBucket}/images/dishes/${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
  try {
    const res = await wx.cloud.uploadFile({ cloudPath, filePath });
    return res.fileID;
  } catch (e) {
    const reason = (e && (e.errMsg || e.message)) || String(e || '未知错误');
    console.error('[uploadDishImage] 云存储上传失败', { cloudPath, filePath, error: e });
    throw new Error('图片上传失败：' + reason.replace(/^cloud\.uploadFile:fail\s*/, '').slice(0, 80));
  }
}

/** 选择并上传一张菜品图，返回 fileID；用户取消时返回空字符串 */
async function pickAndUploadDishImage() {
  try {
    const temp = await chooseOneImage();
    const fileID = await uploadDishImage(temp);
    return fileID;
  } catch (err) {
    if (err.message === '__cancel__') return '';
    throw err;
  }
}

/** 上传微信头像（chooseAvatar 返回的临时文件路径），返回 fileID */
async function uploadAvatar(filePath) {
  const m = /\.[a-zA-Z0-9]+$/.exec(filePath);
  const ext = m ? m[0].toLowerCase() : '.png';
  const cloudPath = `${storageBucket}/images/avatars/${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
  try {
    const res = await wx.cloud.uploadFile({ cloudPath, filePath });
    return res.fileID;
  } catch (e) {
    const reason = (e && (e.errMsg || e.message)) || String(e || '未知错误');
    console.error('[uploadAvatar] 头像上传失败', { cloudPath, filePath, error: e });
    throw new Error('头像上传失败：' + reason.replace(/^cloud\.uploadFile:fail\s*/, '').slice(0, 80));
  }
}

module.exports = { chooseOneImage, uploadDishImage, pickAndUploadDishImage, uploadAvatar };
