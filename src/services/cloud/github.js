import client from "@/request.js";
import {invoke} from "@tauri-apps/api/core";

/**
 * GitHub Gists 同步服务
 */
export class GitHubGistsSync {
  /**
   * 构建同步 URL
   * @param {string} gistsFileId - Gists 文件 ID
   * @param {string} accessToken - GitHub 访问令牌
   * @returns {string} 同步 URL
   */
  static buildSyncUrl(gistsFileId, accessToken) {
    let syncUrl = `https://api.github.com/gists/${gistsFileId}`;
    syncUrl += `?access_token=${accessToken}&id=${gistsFileId}&time=${new Date().getTime()}`;
    return syncUrl;
  }

  /**
   * 构建请求头
   * @param {string} accessToken - GitHub 访问令牌
   * @returns {object} 请求头
   */
  static buildHeaders(accessToken) {
    return {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
    };
  }

  /**
   * 同步数据到 GitHub Gists
   * @param {string} gistsFileId - Gists 文件 ID
   * @param {string} gistsAccessToken - GitHub 访问令牌
   * @param {string} contentEncrypted - 加密后的内容
   * @param {string} nonce - 加密使用的 nonce
   * @param {string} salt - 加密使用的 salt
   * @returns {Promise<object>} 同步结果
   */
  static async syncToCloud(gistsFileId, gistsAccessToken, contentEncrypted, nonce, salt) {
    const url = "https://api.github.com/gists";
    const headers = this.buildHeaders(gistsAccessToken);
    const time = new Date().toLocaleString();
    
    const files = {
      'SyncCloud.json': {
        content: JSON.stringify({
          content: contentEncrypted,
          nonce: nonce,
          salt: salt,
        }),
      }
    };

    if (gistsFileId) {
      // 更新现有 gist
      const res = await client.patch(`${url}/${gistsFileId}`, {
        access_token: gistsAccessToken,
        files: files,
        description: 'ZenSSH Pro Sync @' + time,
        id: gistsFileId
      }, { headers });

      if (res.status === 200) {
        return {
          success: true,
          gistsFileId: res.data.id,
          gistsLastSync: time
        };
      } else {
        throw new Error(`同步请求失败，错误码：${res.status} ${res.statusText}`);
      }
    } else {
      // 创建新 gist
      const res = await client.post(url, {
        access_token: gistsAccessToken,
        files: files,
        description: 'ZenSSH Pro Sync @' + time,
        public: false,
      }, { headers });

      if (res.status === 201) {
        return {
          success: true,
          gistsFileId: res.data.id,
          gistsLastSync: time
        };
      } else {
        throw new Error(`同步请求失败，错误码：${res.status} ${res.statusText}`);
      }
    }
  }

  /**
   * 从 GitHub Gists 加载数据
   * @param {string} gistsFileId - Gists 文件 ID
   * @param {string} accessToken - GitHub 访问令牌
   * @param {string} userPass - 用户密码
   * @returns {Promise<object>} 加载的数据
   */
  static async loadFromCloud(gistsFileId, accessToken, userPass) {
    const syncUrl = this.buildSyncUrl(gistsFileId, accessToken);
    const headers = this.buildHeaders(accessToken);

    // 加载并解密数据
    const res = await client.get(syncUrl, {headers});
    const cloudJson = JSON.parse(res.data.files['SyncCloud.json'].content);
    
    // 通过加密salt 获取真实密钥
    let keyB64 = await invoke("encrypt_derive_key", {password: userPass, salt: cloudJson.salt});
    const decrypt = await invoke("encrypt_decrypt_data", {
      cipherB64: cloudJson.content,
      nonceB64: cloudJson.nonce,
      keyB64: keyB64,
    });

    return {
      cloudContent: JSON.parse(decrypt),
      updatedAt: res.data.updated_at
    };
  }
}
