<template>
  <div class="container" v-loading="isLoading">
  <el-config-provider :locale="locale">
    <index-mobile v-if="isMobile"/>
    <el-container v-else-if="isPc">
      <el-header height="40px" class="header">
        <el-menu mode="horizontal"
                 class="app-menu"
                 menu-trigger="click"
                 :default-active="activeMenu"
                 :router="false"
                 @select="handleMenuSelect"
                 data-tauri-drag-region>
<!--          <el-sub-menu index="1">
            <template #title>文件</template>
            <el-menu-item index="2-1">导入配置</el-menu-item>
            <el-menu-item index="2-2">保存配置</el-menu-item>
            <el-divider />
            <el-menu-item index="2-3" @click="appExit">退出</el-menu-item>
          </el-sub-menu>-->
          <el-menu-item index="2" @click="toggleSessionManage">{{ $t('main.host') }}</el-menu-item>
          <el-menu-item index="3" @click="openSetting">{{ $t('main.setting') }}</el-menu-item>
          <el-menu-item index="4" @click="handleCheckUpdate(true)">{{update ? ($t('app.updateAvailable') + update.version) : $t('app.checkUpdate')}}</el-menu-item>
          <el-menu-item index="5" @click="showAbout">{{ $t('main.about') }}</el-menu-item>
        </el-menu>

        <el-dialog
            v-model="showUpdater"
            title="检查到更新"
            width="500">
          <div class="update-content">
            <p>当前版本: {{ currentVersion }}</p>
            <p>最新版本: {{ update.version }}</p>
            <div class="release-notes" v-if="update.releaseNotes || update.notes">
              <h4>更新内容:</h4>
              <pre>{{ update.releaseNotes || update.notes }}</pre>
            </div>
          </div>
          <template #footer>
            <div class="dialog-footer">
              <el-button @click="showUpdater = false">Cancel</el-button>
              <el-button type="primary" @click="handleAppUpdate">
                立即更新
              </el-button>
            </div>
          </template>
        </el-dialog>
      </el-header>
      <el-splitter>
        <el-splitter-panel :min="200" :size="asideSize">
          <connect-manage ref="connectManage"/>
        </el-splitter-panel>
        <el-splitter-panel :min="200">
          <terminal-tabs ref="terminalTabs"/>
        </el-splitter-panel>
      </el-splitter>
    </el-container>
  </el-config-provider>
  </div>
</template>

<script>
import {check} from '@tauri-apps/plugin-updater';
import {openUrl} from '@tauri-apps/plugin-opener'
import {listen} from '@tauri-apps/api/event'
import {relaunch, exit} from '@tauri-apps/plugin-process'
import {type} from '@tauri-apps/plugin-os'
import {app} from '@tauri-apps/api'
import ConnectManage from "./views/ConnectManage.vue";
import TerminalTabs from "./views/TerminalTabs.vue";
import {appConfigStore, appRunState, useMngStore, useTabsStore} from "@/store.js";
import IndexMobile from "@/IndexMobile.vue";
import {isMobile} from "@/commons.js";
import {checkAndroidUpdate, openAndroidUpdate} from "@/services/update";
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import en from 'element-plus/es/locale/lang/en'

export default {
  name: "Tauri",
  components: {IndexMobile, TerminalTabs, ConnectManage},
  data() {
    return {
      isLoading: true, locale: zhCn,

      asideSize: 200,
      activeMenu: "",
      isMobile: false, isPc: false,

      showUpdater: false, update: null,
      currentVersion: '0.1.0'
    }
  },
  async mounted() {
    // 获取当前应用版本
    try {
      this.currentVersion = await app.getVersion();
    } catch (error) {
      console.error('获取版本号失败:', error);
    }

    // 加载密钥串
    while (true) {
      let syncPass = await appRunState().keyringGet()
      if (!syncPass) { //必须初始化密钥
        let setPass = await this.$prompt(
            this.$t('app.setKeyPrompt'),
            this.$t('app.setKey'), {
              showClose: false,
              showCancelButton: false,
              closeOnClickModal: false,
              closeOnEsc: false,
              dangerouslyUseHTMLString: true,
            });
        if (!setPass.value) {
          this.notify({message: this.$t('app.mustSetKey'), type: "warning", zIndex: 19999});
          continue;
        }
        await appRunState().keyringSet(setPass.value)
      } else {
        // 密钥处理成功后跳出
        break;
      }
    }

    // 国际化初始化
    this.loadI18n()
    this.$bus.on('change-i18n', () => {
      this.loadI18n()
    })

    // 主题初始化
    this.loadTheme()
    this.$bus.on('change-theme', () => {
      this.loadTheme()
    })

    // 检查设备类型
    if (isMobile()) {
      this.isMobile = true
      this.asideSize = 0;
      // 对于Android平台，也在启动时检查更新
      const currentPlatform = type();
      if (currentPlatform === 'android') {
        this.handleCheckUpdate();
      }
    } else {
      this.isPc = true;
      this.handleCheckUpdate();
	  this.$bus.on('show-host-list', () => {
		  this.toggleSessionManage();
	  })
    }
    await this.$nextTick();

    // Rust 后端 全局事件监听
    listen("ssh_close", event => {
      const {session_id, exit_status} = event.payload;
      this.$bus.emit("ssh_close_" + session_id, {session_id, exit_status});
    }).catch()

    this.initAppData().catch(err => {
      this.notify({message: "配置同步失败：" + err, type: "error"})
    }).finally(() => {
      // 推送一次配置信息到后端
      useMngStore().syncConfig();
      // 结束loading
      this.isLoading = false
    })
  },
  methods: {
    loadI18n() {
      this.$i18n.locale = appConfigStore().locale
      this.locale = this.$i18n.locale === "zhCn" ? zhCn : en
    },
    loadTheme() {
      const theme = appConfigStore().theme
      document.documentElement.setAttribute('data-theme', theme)
      // 应用Element Plus的主题
      if (theme === 'dark') {
        import('element-plus/theme-chalk/dark/css-vars.css')
      }
    },
    async initAppData() {
      // 加载云端同步数据
      this.isLoading = true
      let res = await appConfigStore().loadByCloud()
      if (res) {
        this.notify({message: "加载云端数据成功", type: "success"})
        this.$forceUpdate()
      }
    },
    async handleCheckUpdate(byUser) {
      const currentPlatform = type();
      
      if (currentPlatform === 'android') {
        // Android平台使用自定义更新检测
        try {
          const update = await checkAndroidUpdate();
          if (update) {
            this.update = update;
            this.showUpdater = true;
          } else {
            if (byUser) {
              this.notify({type: 'success', message: '暂无更新，开发者正在噼里啪啦中...'});
            }
          }
        } catch (err) {
          console.error('检查更新失败:', err);
          if (byUser) {
            this.notify({type: 'primary', message: '暂无更新，因为开发者弄坏了更新服务器:' + err});
          }
        }
      } else {
        // 其他平台使用官方updater
        check().then(update => {
          if (update) {
            this.update = update;
            this.showUpdater = true
          } else {
            if (byUser) {
              this.notify({type: 'success', message: '暂无更新，开发者正在噼里啪啦中...'});
            }
          }
        }).catch(err => {
          this.notify({type: 'primary', message: '暂无更新，因为开发者弄坏了更新服务器:' + err});
        })
      }
    },
    async handleAppUpdate() {
      const currentPlatform = type();
      
      if (currentPlatform === 'android') {
        // Android平台使用自定义更新安装
        if (this.update && this.update.url) {
          openAndroidUpdate(this.update.url);
          this.showUpdater = false;
        }
      } else {
        // 其他平台使用官方updater
        let downloaded = 0;
        let contentLength = 0;
        // alternatively we could also call update.download() and update.install() separately
        await this.update.downloadAndInstall((event) => {
          switch (event.event) {
            case 'Started':
              contentLength = event.data.contentLength;
              console.log(`started downloading ${event.data.contentLength} bytes`);
              break;
            case 'Progress':
              downloaded += event.data.chunkLength;
              console.log(`downloaded ${downloaded} from ${contentLength}`);
              break;
            case 'Finished':
              console.log('download finished');
              break;
          }
        });
        console.log('update installed');
        await relaunch();
      }
    },
    handleMenuSelect(index) {
      this.activeMenu = index
      this.$nextTick(() => {
        this.activeMenu = null
      })
    },
    toggleSessionManage() {
      if (this.asideSize > 0) {
        this.asideSize = 0;
      } else {
        this.asideSize = 200;
      }
    },
    openSetting() {
      for (let conn of useTabsStore().connList) {
        if (conn.type === 'setting') {
          this.$refs.terminalTabs.activeTab = 'setting';
          return;
        }
      }
      useTabsStore().connList.push({
        id: 'setting',
        type: 'setting',
        title: this.$t('main.setting'),
        state: 1
      })
    },
    appExit() {
      exit(0).then()
    },
    showAbout(){
      openUrl("https://gitee.com/web/zen-sshpro").then()
    },
  }
}
</script>

<style lang="scss">
.el-drawer {
  height: auto !important;
  user-select: none;
}

.pop-drawer {
  padding: 0 !important;
}

.btn-list {
  .el-alert {
    justify-content: center;
    padding: 16px 16px;
    background: none;

    &:active {
      background: #3d3d3d;
    }

    svg {
      height: 1rem;
      width: 1rem;
    }

    .el-alert__title {
      letter-spacing: 2px;
      font-size: 1rem;
    }
  }
}

@media (max-width: 768px) {
  .el-notification {
    right: auto !important;
    left: 50% !important;
    transform: translateX(-50%) !important;
  }
}
</style>

<style lang="scss" scoped>
.container {
  display: flex;
  flex-direction: column;
  height: calc(100vh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
  .header {
    height: 30px;
    padding: 0;
    text-align: right;
    background: var(--bg-color-header, #525252);
    color: var(--text-color-header, #ffffff);
  }
  .aside-hidden {
    width: 0 !important;
  }
  :deep(.el-splitter) {
    height: calc(100vh - 30px);
  }
  :deep(.el-splitter-panel) {
    background: var(--bg-color-body, #ffffff);
    color: var(--text-color-body, #333333);
  }
  :deep(.update-content) {
    text-align: left;
    .release-notes {
      margin-top: 10px;
      pre {
        white-space: pre-wrap;
        font-size: 12px;
        line-height: 1.4;
        max-height: 200px;
        overflow-y: auto;
      }
    }
  }
}
</style>

<style>
:root {
  font-family: Inter, Avenir, Helvetica, Arial, sans-serif;
  font-size: 16px;
  line-height: 24px;
  font-weight: 400;

  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  -webkit-text-size-adjust: 100%;
  
  /* 亮色主题变量 */
  --bg-color-header: #f8f9fa;
  --text-color-header: #333;
  --bg-color-body: #ffffff;
  --text-color-body: #333333;
  --text-color-sub: #666666;
  --border-color: #e0e0e0;
}

/* 暗色主题变量 */
[data-theme="dark"] {
  --bg-color-header: #525252;
  --text-color-header: #e0e0e0;
  --bg-color-body: #1e1e1e;
  --text-color-body: #e0e0e0;
  --text-color-sub: #94a3b8;
  --border-color: #333333;
}

html, body {
  padding: 0;
  margin: 0;
  background-color: var(--bg-color-body);
  color: var(--text-color-body);
}

.terminal .xterm-helpers {
  width: 0 !important;
  height: 0 !important;
  position: relative;
  opacity: 0;
}
.el-tabs__header {
  margin: 0 !important;
}

.container {
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.el-menu--horizontal {
  --el-menu-horizontal-height: 100%;
  user-select: none;
  background-color: var(--bg-color-header, #525252) !important;
  border-bottom: none !important;
  .el-menu-item {
    padding: 0 10px;
    color: var(--text-color-header) !important;
    &:hover,
    &:focus,
    &.is-active {
      color: var(--el-menu-active-color) !important;
      background-color: rgba(255, 255, 255, 0.1) !important;
    }
  }
  .el-divider--horizontal {
    margin: 5px 0 !important;
  }
}

/* 确保覆盖 Element Plus 的默认样式 */
.el-menu--horizontal .el-menu-item:not(.is-disabled):focus,
.el-menu--horizontal .el-menu-item:not(.is-disabled):hover {
  color: var(--el-menu-active-color) !important;
  background-color: rgba(255, 255, 255, 0.1) !important;
}

.el-menu--horizontal .el-menu-item.is-active {
  color: var(--el-menu-active-color) !important;
  background-color: rgba(255, 255, 255, 0.1) !important;
}

/* 应用主题色中较浅的颜色到分割条拖动器 */
:root .el-splitter-bar__dragger:after,
:root .el-splitter-bar__dragger:before {
  background-color: var(--border-color) !important;
}

/* 应用主题色中较浅的颜色到卡片式标签导航 */
:root .el-tabs--card>.el-tabs__header .el-tabs__nav {
  border-color: var(--border-color) !important;
}

/* 应用主题色中较浅的颜色到卡片式标签头部边框 */
:root .el-tabs--card>.el-tabs__header {
  border-bottom-color: var(--border-color) !important;
}

/* 暗色主题下的样式 */
[data-theme="dark"] .el-splitter-bar__dragger:after,
[data-theme="dark"] .el-splitter-bar__dragger:before {
  background-color: var(--border-color) !important;
}

[data-theme="dark"] .el-tabs--card>.el-tabs__header .el-tabs__nav {
  border-color: var(--border-color) !important;
}

[data-theme="dark"] .el-tabs--card>.el-tabs__header {
  border-bottom-color: var(--border-color) !important;
}

.btn {
  width: 100%;
  padding: 12px;
  border-radius: 12px;
  border: none;
  background: #22c55e;
  color: #052e16;
  font-size: 16px;
  font-weight: 600;
}
</style>
