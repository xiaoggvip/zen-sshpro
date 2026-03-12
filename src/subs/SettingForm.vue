<template>
  <el-form ref="form"
           :model="settingForm"
           :rules="settingRules"
           label-width="5rem"
           class="setting-form"
           size="large"
           label-suffix=":"
           @submit="false">
<!--    <template v-if="isMobile">
      <h3>虚拟键盘配置：</h3>
      <el-form-item label="震动">
        <el-slider v-model="setting.virtualKeyboardVibrate"
                   style="max-width: 80%"
                   :show-tooltip="false"
                   :step="5" show-stops :min="0" :max="50" />
        <span v-if="setting.virtualKeyboardVibrate > 0" style="margin-left: 15px">{{setting.virtualKeyboardVibrate}}ms</span>
        <span v-else style="margin-left: 15px;color: #F40">{{ $t('common.disable') }}</span>
      </el-form-item>
    </template>-->

    <el-tabs v-model="activeTab" type="border-card">
      <!-- 基础配置选项卡 -->
      <el-tab-pane :label="$t('setting.base_config')" name="base">
        <el-form-item :label="$t('setting.keyring')">
          <el-button size="default" type="primary" @click="resetKeyring">{{ $t('common.reset') }}</el-button>
        </el-form-item>
        <el-form-item :label="$t('common.lang')">
          <el-select v-model="settingForm.locale">
            <el-option label="简体中文" value="zhCn"></el-option>
            <el-option label="English" value="en"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item :label="$t('setting.theme')">
          <el-radio-group v-model="settingForm.theme">
            <el-radio :value="'dark'">{{ $t('setting.dark') }}</el-radio>
            <el-radio :value="'light'">{{ $t('setting.light') }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="$t('setting.terminalTheme')">
          <el-select v-model="settingForm.terminalTheme">
            <el-option label="SolarizedDark" value="SolarizedDark"></el-option>
            <el-option label="OneDark" value="OneDark"></el-option>
            <el-option label="Nord" value="Nord"></el-option>
            <el-option label="Gruvbox" value="Gruvbox"></el-option>
            <el-option label="SolarizedLight" value="SolarizedLight"></el-option>
            <el-option label="OneLight" value="OneLight"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item :label="$t('setting.commandHint')">
          <el-switch v-model="settingForm.enableCommandHint" :active-text="$t('common.enable')" :inactive-text="$t('common.disable')"></el-switch>
        </el-form-item>
			<div style="display: inline-block;min-width: 10rem;text-align: center;margin-top: 20px;">
			  <div class="btn" @click="handleSave">{{ $t('common.submit') }}</div>
			</div>
      </el-tab-pane>
      <!-- 同步配置选项卡 -->
      <el-tab-pane :label="$t('setting.sync_config')" name="sync">
        <el-form-item :label="$t('setting.syncType')">
          <el-radio-group v-model="settingForm.syncType">
            <el-radio :value="0">{{ $t('common.disable') }}</el-radio>
            <el-radio :value="1">Gitee Gist</el-radio>
            <el-radio :value="2">Github Gist</el-radio>
            <el-radio :value="3">WebDAV</el-radio>
          </el-radio-group>
        </el-form-item>
        <template v-if="settingForm.syncType === 1 || settingForm.syncType === 2">
          <el-form-item :label="$t('setting.gistsAccessToken')" prop="gistsAccessToken">
            <el-input v-model="settingForm.gistsAccessToken" :placeholder="$t('setting.gistsAccessToken_placeholder')" />
          </el-form-item>
          <el-form-item :label="$t('setting.gistsFileId')" prop="gistsFileId">
            <el-input v-model="settingForm.gistsFileId" :placeholder="$t('setting.gistsFileId_placeholder')" />
          </el-form-item>
          <el-form-item :label="$t('setting.gistsLastSync')">
            <div style="display: block;">
              <span v-if="settingForm.gistsFileId && settingForm.gistsLastSync">
                {{ settingForm.gistsLastSync }}
              </span>
              <span v-else>{{ $t('setting.gistsLastSyncNo') }}</span>
            </div>
            <div style="display: block;margin-left: 20px;">
              <el-button :loading="syncConfigLoading" size="default" type="primary" @click="syncToCloud" style="margin-right: 10px;">
                {{ $t('setting.syncToCloud') }}
              </el-button>
              <el-button :loading="syncConfigLoading" size="default" @click="syncFromCloud">
                {{ $t('setting.syncFromCloud') }}
              </el-button>
            </div>
          </el-form-item>
        </template>
        <template v-if="settingForm.syncType === 3">
          <el-form-item :label="$t('setting.webdavUrl')" prop="webdavUrl">
            <el-input v-model="settingForm.webdavUrl" :placeholder="$t('setting.webdavUrl_placeholder')" />
          </el-form-item>
          <el-form-item :label="$t('setting.webdavUsername')" prop="webdavUsername">
            <el-input v-model="settingForm.webdavUsername" :placeholder="$t('setting.webdavUsername_placeholder')" />
          </el-form-item>
          <el-form-item :label="$t('setting.webdavPassword')" prop="webdavPassword">
            <el-input v-model="settingForm.webdavPassword" type="password" :placeholder="$t('setting.webdavPassword_placeholder')" show-password />
          </el-form-item>
          <el-form-item :label="$t('setting.gistsLastSync')">
            <div style="display: block;">
              <span v-if="settingForm.gistsLastSync">
                {{ settingForm.gistsLastSync }}
              </span>
              <span v-else>{{ $t('setting.gistsLastSyncNo') }}</span>
            </div>
            <div style="display: block;margin-left: 20px;">
              <el-button :loading="syncConfigLoading" size="default" type="primary" @click="syncToCloud" style="margin-right: 10px;">
                {{ $t('setting.syncToCloud') }}
              </el-button>
              <el-button :loading="syncConfigLoading" size="default" @click="syncFromCloud">
                {{ $t('setting.syncFromCloud') }}
              </el-button>
            </div>
          </el-form-item>
        </template>
		<div style="display: inline-block;min-width: 10rem;text-align: center;margin-top: 20px;">
		  <div class="btn" @click="handleSave">{{ $t('common.submit') }}</div>
		</div>
      </el-tab-pane>
      
      <!-- 常用命令选项卡 -->
      <el-tab-pane :label="$t('commonCommands.title')" name="common-commands">
        <div style="height: 500px;">
          <common-commands />
        </div>
      </el-tab-pane>
      
    </el-tabs>

  </el-form>
</template>

<script>
import {appConfigStore, appRunState, useMngStore} from "@/store.js";
import {isMobile} from "@/commons.js";
import {relaunch} from "@tauri-apps/plugin-process"
import CommonCommands from "./CommonCommands.vue"

export default {
  name: "SettingForm",
  components: {
    CommonCommands
  },
  data() {
    let set = appConfigStore();
    return {
      setting: set,
      settingForm: {},
      settingRules: {
        gistsAccessToken: [
          { required: true, message: '请输入授权码', trigger: 'blur' },
        ],
        webdavUrl: [
          { required: true, message: '请输入WebDAV服务器URL', trigger: 'blur' },
        ],
      },
      syncConfigLoading: false,
      isMobile: false,
      activeTab: 'base', // 默认激活同步配置选项卡
    }
  },
  mounted() {
    this.isMobile = isMobile()
    this.settingForm = Object.assign({}, this.setting.$state)
  },
  methods: {
    handleSave(){
      this.$refs.form.validate(valid => {
        if (valid) {
          this.save(() => {
            this.$bus.emit("change-i18n")
            this.$bus.emit("change-theme")
            // 强制重新加载主题
            //setTimeout(() => {
            //  window.location.reload()
            //}, 500)
            this.notify({message: this.$t('common.success'), type: "success"})
          })
        }
      })
    },
    save(func) {
      this.$refs.form.validate(valid => {
        if (valid) {
          this.setting.saveSetting(this.settingForm)
          this.settingForm = Object.assign({}, this.setting.$state)
          this.$nextTick(() => {
            if (typeof func === "function") {
              func()
            }
          })
        }
      })
    },
    resetKeyring() {
      this.$confirm(this.$t('main.confirmResetKeyring'), {showClose: false}).then(() => {
        appRunState().keyringDelete().then(() => {
          relaunch()
        })
      }).catch(() => {})
    },
    async syncToCloud() {
      this.save()
      if (this.setting.syncType === 0) {
        return;
      }
      this.syncConfigLoading = true
      this.setting.syncToCloud().then(() => {
        this.notify({message: this.$t('main.syncSuccess'), type: "success"})
        this.settingForm = Object.assign({}, this.setting.$state)
      }).catch(err => {
        this.notify({message: err, type: "error"})
      }).finally(() => {
        this.syncConfigLoading = false
      })
    },
    async syncFromCloud() {
      this.save()
      if (this.setting.syncType === 0) {
        return;
      }
      this.syncConfigLoading = true
      this.setting.loadByCloud().then(() => {
        this.notify({message: this.$t('main.syncSuccess'), type: "success"})
        this.settingForm = Object.assign({}, this.setting.$state)
      }).catch(err => {
        this.notify({message: err, type: "error"})
      }).finally(() => {
        this.syncConfigLoading = false
      })
    },
  }
}
</script>

<style scoped lang="scss">
h3 {
  text-align: left;
  color: var(--text-color-body, #333333);
  font-weight: 600;
}
.setting-form{
  background-color: var(--bg-color-body, #ffffff);
  color: var(--text-color-body, #333333);
  
  :deep(.el-form-item) {
    margin-bottom: 18px;
  }
  :deep(.el-form-item__error) {
    font-size: 10px;
    color: var(--el-color-danger);
  }
  :deep(.el-form-item__label) {
    color: var(--text-color-body, #333333) !important;
    font-weight: 500;
  }
  :deep(.el-radio__label) {
    color: var(--text-color-body, #333333) !important;
  }
  :deep(.el-select) {
    color: var(--text-color-body, #333333);
  }
  :deep(.el-input__inner) {
    background-color: var(--bg-color-body, #ffffff);
    color: var(--text-color-body, #333333);
    border-color: var(--border-color, #e0e0e0);
  }
  :deep(.el-input__wrapper) {
    background-color: var(--bg-color-body, #ffffff) !important;
    box-shadow: 0 0 0 1px var(--border-color) !important;
    
    &.is-focus {
      box-shadow: 0 0 0 1px var(--el-color-primary-light-9) !important;
    }
  }
  :deep(.el-select-dropdown) {
    background-color: var(--bg-color-body, #ffffff);
    border-color: var(--border-color, #e0e0e0);
  }
  :deep(.el-select-dropdown__item) {
    color: var(--text-color-body, #333333);
  }
  :deep(.el-select-dropdown__item:hover) {
    background-color: var(--el-fill-color-light);
  }
  :deep(.el-tabs__header) {
    border-bottom-color: var(--border-color, #e0e0e0);
    background-color: var(--bg-color-body, #ffffff);
  }
  :deep(.el-tabs--border-card) {
    border-color: var(--border-color, #e0e0e0);
  }
  :deep(.el-tabs--border-card .el-tabs__header) {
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
  :deep(.el-tabs--border-card .el-tabs__content) {
    background-color: var(--bg-color-body, #ffffff);
    border-color: var(--border-color, #e0e0e0);
  }
  :deep(.el-button) {
    --el-button-bg-color: var(--el-color-primary);
    --el-button-border-color: var(--el-color-primary);
    --el-button-text-color: #fff;
  }
  :deep(.el-switch__core) {
    background-color: var(--el-fill-color-dark);
  }
  :deep(.el-switch.is-active .el-switch__core) {
    background-color: var(--el-color-primary);
  }
}
</style>
