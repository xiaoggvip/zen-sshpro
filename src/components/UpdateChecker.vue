<template>
  <div class="update-checker">
    <el-button v-if="showButton" type="primary" @click="handleCheckUpdate(true)">
      {{ update ? ('发现更新: ' + update.version) : '检查更新' }}
    </el-button>

    <el-dialog
        v-model="showUpdater"
        title="检查到更新"
        :width="dialogWidth">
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
          <el-button @click="showUpdater = false">取消</el-button>
          <el-button type="primary" @click="handleAppUpdate">
            立即更新
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script>
import {check} from '@tauri-apps/plugin-updater';
import {type} from '@tauri-apps/plugin-os';
import {app} from '@tauri-apps/api';
import {relaunch} from '@tauri-apps/plugin-process';
import {checkAndroidUpdate, openAndroidUpdate} from "@/services/update";
import {notify} from "@/commons";

export default {
  name: "UpdateChecker",
  props: {
    showButton: {
      type: Boolean,
      default: true
    },
    dialogWidth: {
      type: String,
      default: "500px"
    },
    autoCheck: {
      type: Boolean,
      default: true
    }
  },
  data() {
    return {
      showUpdater: false,
      update: null,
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
    
    // 自动检查更新
    if (this.autoCheck) {
      this.handleCheckUpdate();
    }
  },
  methods: {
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
              notify({type: 'success', message: '暂无更新，开发者正在噼里啪啦中...'});
            }
          }
        } catch (err) {
          console.error('检查更新失败:', err);
          if (byUser) {
            notify({type: 'primary', message: '暂无更新，因为开发者弄坏了更新服务器:' + err});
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
              notify({type: 'success', message: '暂无更新，开发者正在噼里啪啦中...'});
            }
          }
        }).catch(err => {
          if (byUser) {
            notify({type: 'primary', message: '暂无更新，因为开发者弄坏了更新服务器:' + err});
          }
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
    }
  }
}
</script>

<style scoped lang="scss">
.update-checker {
  .update-section {
    margin: 20px 0;
  }
  .update-content {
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
