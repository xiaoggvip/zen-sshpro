import {GitHubGistsSync} from "./github.js";
import {GiteeGistsSync} from "./gitee.js";
import {WebDAVSync} from "./webdav.js";

/**
 * 云同步服务工厂
 */
export class CloudSyncFactory {
  /**
   * 获取同步服务实例
   * @param {number} syncType - 同步类型：0 禁用，1 Gitee，2 GitHub，3 WebDAV
   * @returns {object} 同步服务实例
   */
  static getSyncService(syncType) {
    switch (syncType) {
      case 1:
        return GiteeGistsSync;
      case 2:
        return GitHubGistsSync;
      case 3:
        return WebDAVSync;
      default:
        throw new Error(`不支持的同步类型: ${syncType}`);
    }
  }
}
