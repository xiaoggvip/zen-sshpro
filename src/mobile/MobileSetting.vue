<template>
  <div class="content" style="text-align: center;">
    <setting-form />
    
    <div class="update-section">
      <el-button type="primary" @click="handleCheckUpdate(true)">
        {{ update ? ('发现更新: ' + update.version) : '检查更新' }}
      </el-button>
    </div>

    <el-dialog
        v-model="showUpdater"
        title="检查到更新"
        width="80%">
      <div class="update-content">
        <p>当前版本: {{ currentVersion }}</p>
        <p>最新版本: {{ update.version }}</p>
        <div class="release-notes" v-if="update.releaseNotes">
          <h4>更新内容:</h4>
          <pre>{{ update.releaseNotes }}</pre>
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

    <footer class="mobile-footer">Copyright © 2026, by <a @click="showAbout">xiaogg</a></footer>
  </div>
</template>

<script>
import SettingForm from "@/subs/SettingForm.vue";
import {openUrl} from "@tauri-apps/plugin-opener";
import {checkAndroidUpdate, openAndroidUpdate} from "@/services/update";
import {notify} from "@/commons";
import {app} from '@tauri-apps/api';

export default {
  name: "MobileSetting",
  components: {SettingForm},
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
    this.handleCheckUpdate();
  },
  methods: {
    showAbout(){
      openUrl("https://gitee.com/web/zen-sshpro").then()
    },
    async handleCheckUpdate(byUser) {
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
    },
    handleAppUpdate() {
      if (this.update && this.update.url) {
        openAndroidUpdate(this.update.url);
        this.showUpdater = false;
      }
    }
  }
}
</script>

<style scoped lang="scss">
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 0 10px;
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
  .mobile-footer {
    font-size: 0.9rem;
    margin-top: 20px;
  }
}
</style>
