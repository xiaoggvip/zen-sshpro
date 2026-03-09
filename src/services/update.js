import axios from 'axios';
import {type} from '@tauri-apps/plugin-os';
import {openUrl} from '@tauri-apps/plugin-opener';
import {app} from '@tauri-apps/api';

/**
 * 检查Android平台的更新
 * @returns {Promise<Object|null>} - 返回更新信息或null
 */
export async function checkAndroidUpdate() {
  try {
    // 获取当前应用版本
    const currentVersion = await app.getVersion();
    
    // 从官方更新地址获取最新版本信息
    const response = await axios.get('https://gitee.com/web/zen-sshpro/releases/download/latest/latest.json');
    const updateInfo = response.data;
    
    // 比较版本号
    if (compareVersions(updateInfo.version, currentVersion) > 0) {
      // 获取Android平台的更新信息
      const androidPlatform = updateInfo.platforms['android'];
      
      if (androidPlatform) {
        return {
          version: updateInfo.version,
          url: androidPlatform.url,
          releaseNotes: updateInfo.notes
        };
      }
    }
    
    return null;
  } catch (error) {
    console.error('检查更新失败:', error);
    return null;
  }
}

/**
 * 比较版本号
 * @param {string} version1 - 版本号1
 * @param {string} version2 - 版本号2
 * @returns {number} - 1: version1 > version2, 0: 相等, -1: version1 < version2
 */
function compareVersions(version1, version2) {
  const v1 = version1.split('.').map(Number);
  const v2 = version2.split('.').map(Number);
  
  for (let i = 0; i < Math.max(v1.length, v2.length); i++) {
    const num1 = v1[i] || 0;
    const num2 = v2[i] || 0;
    
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  
  return 0;
}

/**
 * 打开Android更新链接
 * @param {string} url - 更新链接
 */
export function openAndroidUpdate(url) {
  openUrl(url).catch(err => {
    console.error('打开更新链接失败:', err);
  });
}
