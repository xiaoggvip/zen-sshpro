import client from "@/request.js";
import {invoke} from "@tauri-apps/api/core";
import {appConfigStore} from "@/store.js";

/**
 * WebDAV 同步服务
 */
export class WebDAVSync {
  /**
   * 构建完整的文件 URL
   * @param {string} url - WebDAV 服务器 URL
   * @param {string} fileName - 文件名
   * @returns {string} 完整的文件 URL
   */
  static buildFileUrl(url, fileName) {
    return url.endsWith('/') ? `${url}${fileName}` : `${url}/${fileName}`;
  }

  /**
   * 构建认证头
   * @param {string} username - 用户名
   * @param {string} password - 密码
   * @returns {object} 认证头
   */
  static buildAuthHeader(username, password) {
    if (username && password) {
      const auth = btoa(`${username}:${password}`);
      return {
        "Authorization": `Basic ${auth}`
      };
    }
    return {};
  }

  /**
   * 同步数据到 WebDAV
   * @param {string} gistsFileId - 未使用，为了保持方法签名一致
   * @param {string} gistsAccessToken - 未使用，为了保持方法签名一致
   * @param {string} contentEncrypted - 加密后的内容
   * @param {string} nonce - 加密使用的 nonce
   * @param {string} salt - 加密使用的 salt
   * @returns {Promise<object>} 同步结果
   */
  static async syncToCloud(gistsFileId, gistsAccessToken, contentEncrypted, nonce, salt) {
    try {
      // 从 appConfigStore 中获取 WebDAV 配置
      const appConfig = appConfigStore();
      const webdavConfig = {
        url: appConfig.webdavUrl,
        username: appConfig.webdavUsername,
        password: appConfig.webdavPassword
      };

      if (!webdavConfig.url) {
        throw new Error('缺少WebDAV服务器URL');
      }

      const fileName = 'SyncCloud.json';
      const fileUrl = this.buildFileUrl(webdavConfig.url, fileName);
      const authHeaders = this.buildAuthHeader(webdavConfig.username, webdavConfig.password);

      // 准备请求选项
      const options = {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          content: contentEncrypted,
          nonce: nonce,
          salt: salt,
        })
      };

      // 发送请求
      const response = await client.put(fileUrl, options.body, {
        headers: options.headers
      });

      if (response.status >= 200 && response.status < 300) {
        return {
          success: true,
          gistsFileId: '', // WebDAV 不需要文件 ID
          gistsLastSync: new Date().toLocaleString()
        };
      } else {
        throw new Error(`WebDAV上传失败: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error('同步到WebDAV失败:', error);
      throw error;
    }
  }

  /**
   * 从 WebDAV 加载数据
   * @param {string} gistsFileId - 未使用，为了保持方法签名一致
   * @param {string} gistsAccessToken - 未使用，为了保持方法签名一致
   * @param {string} userPass - 用户密码
   * @returns {Promise<object>} 加载的数据
   */
  static async loadFromCloud(gistsFileId, gistsAccessToken, userPass) {
    try {
      // 从 appConfigStore 中获取 WebDAV 配置
      const appConfig = appConfigStore();
      const webdavConfig = {
        url: appConfig.webdavUrl,
        username: appConfig.webdavUsername,
        password: appConfig.webdavPassword
      };

      if (!webdavConfig.url) {
        throw new Error('缺少WebDAV服务器URL');
      }

      const fileName = 'SyncCloud.json';
      const fileUrl = this.buildFileUrl(webdavConfig.url, fileName);
      const authHeaders = this.buildAuthHeader(webdavConfig.username, webdavConfig.password);

      // 准备请求选项
      const options = {
        method: 'GET',
        headers: {
          ...authHeaders
        }
      };

      // 发送请求
      const response = await client.get(fileUrl, {
        headers: options.headers
      });

      if (response.status >= 200 && response.status < 300) {
        const cloudJson = response.data;
        
        // 通过加密salt 获取真实密钥
        let keyB64 = await invoke("encrypt_derive_key", {password: userPass, salt: cloudJson.salt});
        const decrypt = await invoke("encrypt_decrypt_data", {
          cipherB64: cloudJson.content,
          nonceB64: cloudJson.nonce,
          keyB64: keyB64,
        });

        return {
          cloudContent: JSON.parse(decrypt),
          updatedAt: new Date().toISOString() // WebDAV 可能没有更新时间，使用当前时间
        };
      } else {
        throw new Error(`WebDAV下载失败: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error('从WebDAV加载失败:', error);
      throw error;
    }
  }
}
