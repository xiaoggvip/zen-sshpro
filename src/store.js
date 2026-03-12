import {defineStore} from 'pinia'
import {invoke} from "@tauri-apps/api/core";
import {
    initializeKeyring,
    getPassword,
    setPassword,
    deletePassword
} from "@/utils/plugin-keyring.js";
import {CONSTANT, genId} from "@/commons.js";
import client from "@/request.js"
import {CloudSyncFactory} from "@/services/cloud/index.js"

// config 前缀 k_
// session 前缀 s_
/////// genId

function mergeList(list1 = [], list2 = [], keyName) {
    const map = new Map();
    [...list1, ...list2].forEach(item => {
        map.set(item[keyName], item);
    });
    return Array.from(map.values());
}

export const appRunState = defineStore('AppRunningState', {
    persist: false,
    state: () => ({
        keyring: false,
    }),
    actions: {
        async checkKeyring() {
            return new Promise((resolve, reject) => {
                if (!this.keyring) {
                    initializeKeyring(CONSTANT.keyringService).catch(err => {
                        //忽略异常
                    }).finally(() => {
                        this.keyring = true
                        resolve()
                    })
                } else {
                    resolve()
                }
            })
        },
        async keyringGet() {
            await this.checkKeyring()
            return new Promise((resolve, reject) => {
                getPassword(CONSTANT.keyringUser).then(rv => {
                    resolve(rv)
                }).catch(err => {
                    resolve(null)
                })
            })
        },
        async keyringSet(password) {
            await this.checkKeyring()
            return await setPassword(CONSTANT.keyringUser, password)
        },
        async keyringDelete() {
            await this.checkKeyring()
            return await deletePassword(CONSTANT.keyringUser)
        },
    }
});

export const appConfigStore = defineStore('AppConf', {
    persist: true,
    state: () => ({
        // 国际化
        locale: "zhCn",

        // 同步云
        syncType: 0,
        gistsAccessToken: null,
        gistsFileId: null,
        gistsLastSync: null,
        
        // WebDAV 配置
        webdavUrl: null,
        webdavUsername: null,
        webdavPassword: null,

        // 虚拟键盘配置
        virtualKeyboardVibrate: 0,
        
        // 主题设置
        theme: 'dark', // dark or light
        terminalTheme: 'OneDark',
        
        // 常用命令
        commonCommands: {
            treeData: []
        },
        
        // 命令提示功能
        enableCommandHint: false,
    }),
    actions: {
        saveSetting(setting) {
            this.syncType = setting.syncType
            this.gistsAccessToken = setting.gistsAccessToken
            this.gistsFileId = setting.gistsFileId
            this.gistsLastSync = setting.gistsLastSync
            this.webdavUrl = setting.webdavUrl
            this.webdavUsername = setting.webdavUsername
            this.webdavPassword = setting.webdavPassword
            this.virtualKeyboardVibrate = setting.virtualKeyboardVibrate
            this.locale = setting.locale
            this.theme = setting.theme
            this.terminalTheme = setting.terminalTheme
            if (setting.commonCommands) {
                this.commonCommands = setting.commonCommands
            }
            if (setting.enableCommandHint !== undefined) {
                this.enableCommandHint = setting.enableCommandHint
            }
        },
        async syncToCloud() {
            //0. 处理需要同步的数据
            let confData = JSON.parse(JSON.stringify(useMngStore().$state));
            // 清理不需要的数据
            for (let config of confData.configList) {
                delete config.isCloud
            }
            // 包含常用命令
            confData.commonCommands = this.commonCommands;
            let content = JSON.stringify(confData)
            const that = this;
            //1. 生成密钥
            let userPass = await appRunState().keyringGet();
            let salt = await invoke("encrypt_gen_salt");
            let keyB64 = await invoke("encrypt_derive_key", {password: userPass, salt: salt});
            //2. 对数据进行加密
            const res = await invoke("encrypt_encrypt_data", { plaintext: content, keyB64: keyB64 });
            let contentEncrypted = res[0];
            let nonce = res[1];

            //3. 获取同步服务并执行同步
            const syncService = CloudSyncFactory.getSyncService(this.syncType);
            const syncResult = await syncService.syncToCloud(
                this.gistsFileId,
                this.gistsAccessToken,
                contentEncrypted,
                nonce,
                salt
            );

            //4. 更新同步状态
            if (syncResult.success) {
                this.gistsFileId = syncResult.gistsFileId;
                this.gistsLastSync = syncResult.gistsLastSync;
            }
        },
        async loadByCloud() {
            if (this.syncType === 0) {
                return false
            }
            let userPass = await appRunState().keyringGet();

            // 获取同步服务并执行加载
            const syncService = CloudSyncFactory.getSyncService(this.syncType);
            const loadResult = await syncService.loadFromCloud(
                this.gistsFileId,
                this.gistsAccessToken,
                userPass
            );

            // 合并配置
            const cloudContent = loadResult.cloudContent;
            const localContent = useMngStore().$state
            let mergedList = mergeList(cloudContent.configList, localContent.configList, 'configId')
            // 标记本地/云端
            const localIds = new Set(cloudContent.configList.map(item => item.configId));
            mergedList = mergedList.map(item => ({
                ...item,
                isCloud: localIds.has(item.configId)
            }));
            useMngStore().$state = {
                ...cloudContent,
                ...localContent,
                configList: mergedList
            };
            // 恢复常用命令
            if (cloudContent.commonCommands) {
                this.commonCommands = cloudContent.commonCommands;
            }
            this.gistsLastSync = new Date(loadResult.updatedAt).toLocaleString()
            return true
        },
    }
});

export const useMngStore = defineStore('UserConf', {
    persist: true,
    state: () => ({
        configList: [],
    }),
    getters: {
        getById(state, id) {
            return state.configList.find(item => item.configId === id);
        }
    },
    actions: {
        addConfig(config, connectNow) {
            config.configId = 'k_' + genId();
            // 确保新字段有默认值
            this.normalizeConfig(config);
            this.configList.push(config);
            // 同步配置到后端
            this.syncConfig(this.configList).then()

            if (connectNow) {
                useTabsStore().connectConfig(config, 'connect')
            }
        },
        normalizeConfig(config) {
            // 填充默认值
            if (config.port === undefined) config.port = 22;
            if (!config.timeout) config.timeout = 30;
            if (!config.keepaliveInterval) config.keepaliveInterval = 30;
            if (!config.authType) config.authType = 'password';
            if (config.group === undefined) config.group = '';
        },
        removeConfig(id) {
            this.configList = this.configList.filter(item => item.configId !== id)
            this.syncConfig(this.configList).then()
        },
        updateConfig(config) {
            this.normalizeConfig(config);
            let find = this.configList.find(item => item.configId === config.configId)
            if (config.passwordNew !== "***************" && config.passwordNew) {
                config.password = config.passwordNew;
            }
            delete config.passwordNew;
            Object.assign(find, config)
            this.syncConfig(this.configList).then()
        },

        /**
         * 同步配置到后端的 CONFIG_MAP
         */
        async syncConfig() {
            let backendConfig = {};
            this.configList.forEach(item => {
                backendConfig[item.configId] = item;
            })
            await invoke('sync_config', { configMap: backendConfig });
        },
    },
})

export const useTabsStore = defineStore('counter', {
    state: () => ({
        connList: [],
        // 端口转发列表
        portForwards: [],
    }),
    getters: {
        // 获取指定会话的转发列表
        getForwardsBySession: (state) => (sessionId) => {
            return state.portForwards.filter(f => f.sessionId === sessionId);
        }
    },
    actions: {
        connectConfig(config, type) {
            config = Object.assign({}, config);
            let title = config.name || config.username + "@" + config.host;
            let sessionId = "s_" + genId();
            this.connList.push({
                id: sessionId,
                sessionId: sessionId,
                configId: config.configId,
                title: title,
                type: type,
                state: 0,
                config: config,
            });
        },
        connectSuccess(id) {
            let find = this.connList.find(item => item.id === id)
            if (find) find.state = 1
        },
        connectClose(id) {
            let find = this.connList.find(item => item.id === id)
            if (find) find.state = 2
        },
        connectRemove(id) {
            this.connList = this.connList.filter(item => item.id !== id)
        },
        // 端口转发管理
        addPortForward(forward) {
            const newForward = {
                id: 'pf_' + Math.random().toString(36).substring(2),
                sessionId: forward.sessionId,
                channel_id: forward.channel_id,
                local_host: forward.local_host,
                local_port: forward.local_port,
                remote_host: forward.remote_host,
                remote_port: forward.remote_port,
                state: 'active'
            };
            this.portForwards.push(newForward);
        },
        removePortForward(id) {
            this.portForwards = this.portForwards.filter(item => item.id !== id);
        },
        updatePortForwardState(id, state) {
            let find = this.portForwards.find(item => item.id === id);
            if (find) find.state = state;
        },
    },
})
