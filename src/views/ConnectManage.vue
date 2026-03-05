<template>
  <div class="menu">
    <div class="search-box">
      <el-input
          v-model="searchText"
          :placeholder="$t('app.searchHost')"
          clearable
          style="width: 100%;"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
    </div>
    <div v-if="Object.keys(groupedConfigs).length > 0">
      <div v-for="(configs, groupName) in groupedConfigs"
           :key="groupName"
           class="group-container">
        <div class="group-header" @click="toggleGroup(groupName)">
          <el-icon :class="{ 'rotate': expandedGroups.includes(groupName) }"><ArrowRight /></el-icon>
          <span class="group-name">{{ groupName || '未分组' }}</span>
          <span class="group-count">({{ configs.length }})</span>
        </div>
        <div v-if="expandedGroups.includes(groupName)" class="group-content">
          <div v-for="once of configs"
               @dblclick="configReConnect(once)"
               class="config-item"
               @contextmenu="handleContextmenu($event, once)"
               :key="once.configId">
            <div class="title">{{ once.name }}</div>
            <div class="subtitle">
              <el-icon v-if="once.isCloud" color="#22c55e"><UploadFilled /></el-icon>
              {{ once.username }}@{{ once.host }}
            </div>
          </div>
        </div>
      </div>
    </div>
    <div v-else-if="configList.length > 0" style="padding: 10px; text-align: center; color: #999;">
      没有匹配的主机
    </div>
    <div style="padding-top: 10px;text-align: center;">
      <el-button @click="showConnectAdd" type="primary">{{ $t('main.quickConnect') }}</el-button>
    </div>

    <el-dialog
        v-model="showConnect"
        :title="(configAdd ? $t('common.create') : $t('common.update')) + $t('main.conn')"
        :close-on-click-modal="false"
        :close-on-press-escape="false"
        top="5vh"
        modal-class="app-dialog">
      <connect-form ref="connectForm" v-model="config" />
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="showConnect = false">{{ $t('common.cancel') }}</el-button>
          <el-button v-if="configAdd" type="primary" @click="quickConnect">
            {{ $t('main.quickConnect') }}
          </el-button>
          <el-button v-else type="primary" @click="saveConfig">
            {{ $t('common.submit') }}
          </el-button>
        </div>
      </template>
    </el-dialog>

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
            <el-dropdown-item @click="dropdownConnect">{{ $t('main.quickConnect') }}</el-dropdown-item>
          <el-dropdown-item @click="dropdownConnectSftp">{{ $t('sftp.main') }}</el-dropdown-item>
          <el-dropdown-item @click="dropdownShowConfig">{{ $t('main.setting') }}</el-dropdown-item>
          <el-dropdown-item @click="dropdownRemove">{{ $t('common.delete') }}</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script>
import ConnectForm, {DEFAULT_CONFIG} from "@/subs/ConnectForm.vue";
import {useMngStore, useTabsStore} from "@/store.js";
import {isMobile} from "@/commons.js";
import {Search, ArrowRight, UploadFilled} from "@element-plus/icons-vue";

export default {
  name: "ConnectManage",
  components: {ConnectForm, Search, ArrowRight, UploadFilled},
  data() {
    const appMng = useMngStore();
    const defaultConfig = Object.assign({}, DEFAULT_CONFIG);
    return {
      isMobile: false,
      appMng: appMng,
      showConnect: false,
      configAdd: true,
      searchText: '',
      expandedGroups: [],

      triggerRef: {
        getBoundingClientRect: () => (DOMRect.fromRect()),
      },
      triggerConfig: null,
      config: defaultConfig,
    }
  },
  computed: {
    configList() {
      return this.appMng.configList
    },
    filteredConfigs() {
      if (!this.searchText) {
        return this.configList;
      }
      const searchLower = this.searchText.toLowerCase();
      return this.configList.filter(config => {
        return (
          config.name.toLowerCase().includes(searchLower) ||
          config.host.toLowerCase().includes(searchLower) ||
          config.username.toLowerCase().includes(searchLower) ||
          (config.group && config.group.toLowerCase().includes(searchLower))
        );
      });
    },
    groupedConfigs() {
      const groups = {};
      this.filteredConfigs.forEach(config => {
        const groupName = config.group || '未分组';
        if (!groups[groupName]) {
          groups[groupName] = [];
        }
        groups[groupName].push(config);
      });
      return groups;
    }
  },
  mounted() {
    // 初始化时展开所有分组
    this.expandedGroups = Object.keys(this.groupedConfigs);
    if (isMobile()) {
      this.isMobile = true
    }
    this.$bus.on('show-quick-connect', () => {
      this.showConnectAdd()
    })
  },
  watch: {
    groupedConfigs: {
      handler(newGroups) {
        // 当分组变化时，确保新分组也被展开
        const groupNames = Object.keys(newGroups);
        groupNames.forEach(groupName => {
          if (!this.expandedGroups.includes(groupName)) {
            this.expandedGroups.push(groupName);
          }
        });
        // 移除不存在的分组
        this.expandedGroups = this.expandedGroups.filter(groupName => groupNames.includes(groupName));
      },
      deep: true
    }
  },
  methods: {
    toggleGroup(groupName) {
      const index = this.expandedGroups.indexOf(groupName);
      if (index > -1) {
        this.expandedGroups.splice(index, 1);
      } else {
        this.expandedGroups.push(groupName);
      }
    },
    showConnectAdd(){
      this.config = Object.assign({}, DEFAULT_CONFIG)
      this.showConnect = true
      this.configAdd = true
    },
    quickConnect(){
      this.$refs.connectForm.valid(() => {
        this.showConnect = false
        this.appMng.addConfig(this.config, true)
      })
    },
    configReConnect(config){
      useTabsStore().connectConfig(config, 'connect')
    },

    dropdownConnect() {
      this.configReConnect(this.triggerConfig)
    },
    dropdownConnectSftp() {
      useTabsStore().connectConfig(this.triggerConfig, 'sftp')
    },
    dropdownShowConfig() {
      this.showConnect = true
      this.configAdd = false
      this.$nextTick(() => {
        this.config = Object.assign({passwordNew: "***************"}, this.triggerConfig)
      })
    },
    dropdownRemove() {
      this.$confirm(this.$t('main.confirmDelete'), {showClose: false}).then(() => {
        this.appMng.removeConfig(this.triggerConfig.configId)
        this.notify({
          type: 'success',
          message: this.$t('common.success'),
        })
      }).catch(() => {})
    },
    saveConfig() {
      this.$refs.connectForm.valid(() => {
        this.appMng.updateConfig(this.config)
        this.showConnect = false
        this.configAdd = true
      })
    },
    handleContextmenu(event, config) {
      const { clientX, clientY } = event
      this.triggerRef.getBoundingClientRect = () => (DOMRect.fromRect({
        x: clientX,
        y: clientY,
      }))
      event.preventDefault()
      this.$refs.dropdownRef.handleOpen()
      this.triggerConfig = config
    },
  }
}
</script>

<style scoped lang="scss">
@media (max-width: 768px) {
  :deep(.el-dialog) {
    width: 90% !important;
  }
}

.search-box {
  padding: 0 10px;
}

.group-container {
  margin-bottom: 10px;
}

.group-header {
  display: flex;
  align-items: center;
  padding: 8px 10px;
  cursor: pointer;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  margin: 0 10px;
  transition: background 0.3s;
  &:hover {
    background: rgba(255, 255, 255, 0.2);
  }
}

.group-name {
  font-weight: bold;
  margin-left: 8px;
  flex: 1;
}

.group-count {
  font-size: 0.8rem;
  color: rgba(255, 255, 255, 0.6);
}

.group-content {
  margin-left: 20px;
  margin-right: 10px;
}

.config-item {
  padding: 3px 10px 0;
  border-bottom: 1px solid #DDD;
  cursor: pointer;
  .title {
    font-size: 1.1rem;
    line-height: 1.5rem;
  }
  .subtitle {
    font-size: 0.8rem;
    :deep(.el-icon svg) {
      width: 10px;
      height: 10px;
    }
  }
  &:hover {
    .title, .subtitle {
      color: var(--el-color-primary);
    }
  }
}

.menu {
  background: var(--bg-color-header, #333);
  height: 100%;
  color: var(--text-color-body, #ffffff);
  overflow-y: auto;
}

.config-item {
  border-bottom: 1px solid var(--border-color, #DDD);
}

.rotate {
  transform: rotate(90deg);
  transition: transform 0.3s;
}

:deep(.el-icon) {
  transition: transform 0.3s;
}

/* 弹窗样式 */
:deep(.el-input__wrapper) {
	background-color: var(--bg-color-body, #ffffff) !important;
	box-shadow:0 0 0 1px var(--border-color,var(--border-color)) inset !important;
}
:deep(.el-dialog) {
  background-color: var(--bg-color-body, #ffffff) !important;
  color: var(--text-color-body, #333333) !important;
  .el-dialog__header {
    border-bottom: 1px solid var(--border-color, #e0e0e0) !important;
  }
  .el-dialog__title {
    color: var(--text-color-header, #333) !important;
  }
  .el-dialog__body {
    background-color: var(--bg-color-body, #ffffff) !important;
    color: var(--text-color-body, #333333) !important;
  }
  .el-dialog__footer {
    border-top: 1px solid var(--border-color, #e0e0e0) !important;
  }
}
</style>
