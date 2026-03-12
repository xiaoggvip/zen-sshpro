<template>
  <el-tabs
      ref="tab"
      v-model="activeTab"
      type="card"
      :class="activeTab === 'welcome' ? 'terminal-tabs-welcome' : 'terminal-tabs'"
      @contextmenu="handleContextmenu">
    <el-tab-pane
        v-for="item in tabs"
        :key="item.id"
        :name="item.id">
      <template #label>
        <template v-if="item.type === 'connect' || item.type === 'sftp'">
          <el-icon v-if="item.state === 0" color="#409EFF" class="is-loading"><Loading /></el-icon>
          <el-icon v-if="item.state === 1" color="#67C23A"><Link /></el-icon>
          <el-icon v-if="item.state === 2" color="#F40"><CircleCloseFilled/></el-icon>
        </template>
        <el-icon v-else-if="item.type === 'welcome'" color="#409EFF"><HomeFilled /></el-icon>
        <el-icon v-else-if="item.type === 'setting'" color="#67C23A"><Setting /></el-icon>
        <span>{{ item.title }}</span>
        <el-icon class="tab-icon" @click="removeTab($event, item.sessionId || item.id)"><CloseBold /></el-icon>
      </template>
      <el-empty
          v-if="item.type === 'welcome'"
          image="/logo.png"
          description=" ">
        <div slot="description">{{ $t('common.hello') }}</div>
        <el-button style="margin-top: 30px;" type="primary" @click="showQuickConn">{{ $t('main.quickConnect') }}</el-button>
      </el-empty>

      <div v-else-if="item.type === 'setting'" class="setting-tab">
        <setting-form />
      </div>

      <terminal ref="xterm" v-else-if="item.type === 'connect'" :session="item"/>

      <sftp-file-browser :ref="'sftp_' + item.sessionId" v-else-if="item.type === 'sftp'" :session="item"/>
    </el-tab-pane>

    <el-tab-pane v-if="isMobile && tabs.length <= 0" :closable="false" name="welcome">
      <template #label>
        <el-icon color="#409EFF"><HomeFilled /></el-icon>
        <span>Welcome</span>
      </template>
      <el-empty image="/logo.png"
                description=" ">
        <div slot="description">{{ $t('common.hello') }}</div>
        <el-button style="margin-top: 30px;" type="primary" @click="showQuickConn">{{ $t('main.quickConnect') }}</el-button>
      </el-empty>
    </el-tab-pane>

    <el-dropdown
        v-if="!isMobile"
        ref="dropdownRef"
        :virtual-ref="triggerRef"
        :show-arrow="false"
        :popper-options="{ modifiers: [{ name: 'offset', options: { offset: [0, 0] } }] }"
        virtual-triggering
        trigger="contextmenu"
        placement="bottom-start">
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item>Action 1</el-dropdown-item>
          <el-dropdown-item>Action 2</el-dropdown-item>
          <el-dropdown-item>Action 3</el-dropdown-item>
          <el-dropdown-item>Action 4</el-dropdown-item>
          <el-dropdown-item>Action 5</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </el-tabs>
</template>

<script>
import { keepScreenOn } from "tauri-plugin-keep-screen-on-api";
import Terminal from "@/subs/Terminal.vue";
import SftpFileBrowser from "@/subs/SftpFileBrowser.vue";
import {invoke} from "@tauri-apps/api/core";
import { onBackButtonPress } from "@tauri-apps/api/app";
import {useTabsStore} from "@/store.js";
import SettingForm from "@/subs/SettingForm.vue";
import {isMobile} from "@/commons.js";
import {HomeFilled, Setting, Loading, Link, CircleCloseFilled, CloseBold} from "@element-plus/icons-vue";

export default {
  name: "TerminalTabs",
  props: {
    active: {
      require: true,
      default: false,
    }
  },
  components: {SettingForm, Terminal, SftpFileBrowser},
  data() {
    const tabStore = useTabsStore()
    return {
      isMobile: false,
      activeTab: 'welcome',
      tabStore: tabStore,
      tabs: tabStore.connList,
      triggerRef: {
        getBoundingClientRect: () => (DOMRect.fromRect()),
      },
    }
  },
  watch: {
    'tabStore.connList': {
      handler(newVal) {
        this.tabs = newVal;
        this.autoFocusTab()
      },
      deep: true
    },
    active: {
      handler(newVal) {
        // 激活时 保持屏幕常亮
        keepScreenOn(newVal)
      },
    },
  },
  computed: {
    activeTabContext() {
      return this.tabs.filter( value => value.sessionId === this.activeTab)
    }
  },
  beforeUnmount() {
    keepScreenOn(false)
  },
  mounted() {
    if (isMobile()) {
      this.isMobile = true
    } else {
      // 仅在PC端保留该页面
      this.tabStore.connList.push({
        id: 'welcome',
        type: 'welcome',
        title: 'Welcome',
        state: 1
      })
    }
  },
  methods: {
    async onBackButtonPress() {
      if (this.isMobile && this.activeTabContext && this.activeTabContext.length) {
        let context = this.activeTabContext[0]
        if (context.type === 'sftp' && this.$refs['sftp_' + context.sessionId]) {
          this.$refs['sftp_' + context.sessionId][0].onBackButtonPress()
          return false
        }
      }
      return true
    },
    autoFocusTab() {
      if (this.tabs.length > 0) {
        // 默认激活最后一个Tab
        this.activeTab = this.tabs[this.tabs.length - 1].id
      } else {
        this.activeTab = 'welcome'
        this.$bus.emit('tab-only-one')
      }
    },
    removeTab(e, sessionId) {
      if (sessionId.startsWith("s_")) {
        this.$confirm(this.$t('connect.confirmDisconnect'), {showClose: false}).then(() => {
          this.closeTerminal(sessionId).then(() => {
            this.tabStore.connectRemove(sessionId)
          })
          this.notify({
            type: 'success',
            message: this.$t('connect.successDisconnect'),
          })
        }).catch(() => {})
      } else {
        this.tabStore.connectRemove(sessionId)
      }
      e.stopPropagation()
    },
    async closeTerminal(sessionId) {
      await invoke("ssh_close", {sessionId: sessionId});
    },
    showQuickConn() {
      this.$bus.emit('show-quick-connect')
    },

    handleContextmenu(event) {
      // 暂未启用
      /*const { clientX, clientY } = event
      this.triggerRef.getBoundingClientRect = () => (DOMRect.fromRect({
        x: clientX,
        y: clientY,
      }))
      event.preventDefault()
      this.$refs.dropdownRef.handleOpen()*/
    },
  }
};
</script>

<style scoped lang="scss">
.terminal-tabs-welcome {
  height: calc(100vh - 100px);
}
:deep(.el-tabs__item.is-active) {
padding-left: 10px !important;
padding-right: 10px !important;
}
:deep(.el-tabs__header .el-tabs__item.is-active) {
border-left-color: var(--border-color) !important;
border-bottom-color: var(--el-color-primary) !important;
color: var(--el-color-primary) !important;
}
:deep(.el-tabs__header .el-tabs__item) {
border-left-color: var(--border-color) !important;
color: var(--text-color-body) !important;
border-bottom-color: var(--border-color) !important;
}
.terminal-tabs {
  height: calc(100vh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 30px);
  background: var(--bg-color-body, #222);
  color: var(--text-color-body, #ffffff);
  
  :deep(.el-tabs__item) {
    color: var(--text-color-body, #ffffff) !important;
  }
  
  :deep(.el-tabs--card) {
    border-color: var(--border-color, #e0e0e0);
  }
  
  :deep(.el-tabs--card > .el-tabs__header) {
    border-bottom-color: var(--border-color, #e0e0e0);
    
    .el-tabs__nav {
      border-color: var(--border-color, #e0e0e0);
    }
    
    .el-tabs__item {
      background-color: var(--bg-color-body, #ffffff);
      color: var(--text-color-body, #333333);
      border-color: var(--border-color, #e0e0e0);
      
      &:hover {
        color: var(--el-color-primary);
        border-color: var(--el-color-primary);
      }
      
      &.is-active {
        background-color: var(--bg-color-body, #ffffff);
        color: var(--el-color-primary);
        border-color: var(--border-color, #e0e0e0);
        border-bottom-color: var(--bg-color-body, #ffffff) !important;
      }
    }
  }
  
  :deep(.el-tabs--card > .el-tabs__content) {
    background-color: var(--bg-color-body, #ffffff);
    border-color: var(--border-color, #e0e0e0);
  }
  
  .tab-icon {
    width: 10px;
    height: 10px;
    padding: 2px;
    margin-left: 10px;
    border-radius: 50%;
    &:hover {
      background: var(--el-color-primary);
      color: #FFF;
    }
  }

  .setting-tab {
    padding: 20px;
    max-height: calc(100vh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 120px);
    overflow-y: auto;
  }
}
@media (max-width: 768px) {
  .terminal-tabs {
    height: calc(100vh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  }
}
</style>
