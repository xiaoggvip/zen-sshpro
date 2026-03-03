<template>
  <div class="file-manager">
    <!-- 顶部栏 -->
    <div class="toolbar">
      <div class="path">
        📂 
        <input 
          v-model="currentDir" 
          @keyup.enter="navigateToPath" 
          class="path-input"
          placeholder="输入路径并按回车"
        />
      </div>
      <div class="actions">
        <button @click="bakHostTab">🏡 Host</button>
        <button @click="goUp">🔼 Back</button>
        <button @click="mkdir">📁 mkdir</button>
        <button @click="upload">📤 upload</button>
      </div>
    </div>

    <!-- 文件编辑器 -->
    <div v-if="editingFile" class="file-editor-container">
      <file-editor 
        :file-info="editingFile" 
        :session-id="sessionId" 
        :active="true"
        @close="handleCloseEditor"
      />
    </div>

    <!-- 文件列表 -->
    <el-scrollbar v-else class="file-list">
      <ul>
        <li
            v-for="item in sortedFiles"
            :key="item.filename"
            class="file-item"
            @click="open(item)"
        >
      <span class="icon">
        {{ item.is_dir ? '📁' : '📄' }}
      </span>
          <span class="name">{{ item.filename }}</span>

          <span v-if="!item.is_dir" class="more">⋯</span>
        </li>
      </ul>
    </el-scrollbar>

    <el-drawer :model-value="activeFile != null" direction="btt" :with-header="false" size="25%" body-class="pop-drawer" @close="activeFile = null">
      <template #default>
        <div class="btn-list">
          <el-alert v-if="isTextFile(activeFile?.filename)" title="编辑" type="primary" show-icon :closable="false" @click="handleEdit">
            <template #icon><Edit /></template>
          </el-alert>
          <el-alert title="下载" type="primary" show-icon :closable="false" @click="handleDownload">
            <template #icon><Download /></template>
          </el-alert>

          <el-alert title="删除" type="danger" show-icon :closable="false" @click="handleDelete">
            <template #icon><Delete /></template>
          </el-alert>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script>
import {open, save} from '@tauri-apps/plugin-dialog';
import {writeFile, exists, create, readFile} from '@tauri-apps/plugin-fs';
import {Channel, invoke} from '@tauri-apps/api/core'
import {useTabsStore} from "@/store.js";
import {genId, sep} from "@/commons.js";
import FileEditor from '@/subs/FileEditor.vue';
import {Edit, Download, Delete, View} from '@element-plus/icons-vue';

export default {
  components: {
    FileEditor,
    Edit,
    Download,
    Delete,
    View
  },
  props: {
    session: {
      type: Object,
      required: true
    }
  },
  computed: {
    sessionId(){
      return this.session.sessionId;
    },
    sortedFiles() {
      return [...this.files].sort((a, b) => {
        // 1️⃣ 目录优先
        if (a.is_dir !== b.is_dir) {
          return a.is_dir ? -1 : 1
        }

        // 2️⃣ 同类型按文件名排序
        return a.filename.localeCompare(
            b.filename,
            undefined,
            { sensitivity: 'base' } // 忽略大小写
        )
      })
    },
  },
  data() {
    const tabStore = useTabsStore();
    return {
      tabStore: tabStore,
      currentDir: '.',
      files: [],
      activeFile: null,
      editingFile: null,
      downloadShow: false, downloadProgress: 0,
    }
  },
  mounted() {
    this.connect().then(() => {
      this.tabStore.connectSuccess(this.sessionId);
      this.$bus.on("ssh_close_" + this.sessionId, () => {
        this.disconnect();
      });
    }).catch(err => {
      this.disconnect();
      this.notify({
        type: 'warning',
        message: '连接失败:' + err,
      });
    });
  },
  beforeUnmount() {
    this.disconnect();
  },
  methods: {
    onBackButtonPress() {
      if (this.downloadShow) {
        this.handleDownloadCancel()
        return
      }
      if (this.activeFile) {
        this.activeFile = null
        return
      }
      if (this.currentDir === '/') {
        this.bakHostTab()
        return
      }
      this.goUp()
    },
    async connect() {
      const connectConfig = Object.assign({}, this.session.config)
      connectConfig.configId = this.session.configId
      connectConfig.sessionId = this.session.sessionId
      const onEvent = new Channel();
      await invoke("ssh_connect", {
        onEvent: onEvent,
        sessionId: this.sessionId,
        cols: 60,
        rows: 40,
        config: connectConfig
      });
      // 获取当前目录
      await invoke('ssh_sftp_open', { sessionId: this.sessionId })
      this.currentDir = await invoke('ssh_sftp_canonicalize', { sessionId: this.sessionId, filePath: '.' })
      await this.loadDir()
    },
    async loadDir() {
      this.files = await invoke('ssh_sftp_listdir', {
        sessionId: this.sessionId,
        dir: this.currentDir,
      })
    },

    async open(item) {
      if (item.is_dir) {
        this.currentDir =
            this.currentDir.replace(/\/$/, '') +
            '/' +
            item.filename
        await this.loadDir()
      } else {
        this.activeFile = item
      }
    },
    async handleDownload() {
      const serverFilePath = this.currentDir + '/' + this.activeFile.filename
      const fileName = this.activeFile.filename
      this.activeFile = null
      const savePath = await save({title: "Save " + fileName})
      // 清空文件
      await writeFile(savePath, new Uint8Array([]));
      this.downloadProgress = 1
      this.downloadShow = true
      this.downloadTaskId = "task_" + genId()
      const onDownEvent = new Channel();
      onDownEvent.onmessage = async ({ event, data }) => {
        if (event === 'chunk') {
          // 逐步追加文件
          await writeFile(savePath, Uint8Array.from(data.data), {
            append: true,
          });
        }
        if (event === 'process') this.downloadProgress = data.val;
        if (event === 'cancelled') {
          this.notify({message: "下载已取消", type: "success"})
        }
      };
      invoke('ssh_sftp_read', {
        taskId: this.downloadTaskId,
        sessionId: this.sessionId,
        filePath: serverFilePath,
        onDownEvent: onDownEvent,
      }).catch().finally(() => {
        this.downloadShow = false;
      })
    },
    handleDownloadCancel() {
      if (this.downloadTaskId) {
        invoke('ssh_sftp_read_cancel', {
          taskId: this.downloadTaskId,
        }).catch().finally(() => {
          this.downloadTaskId = null
        })
      }
    },
    async handleDelete() {
      this.$confirm("确认删除该文件？", {showClose: false}).then(rv => {
        const loading = this.$loading({})
        invoke('ssh_sftp_remove_file', {
          sessionId: this.sessionId,
          file: this.currentDir + '/' + this.activeFile.filename,
        }).then(_ => {
          this.activeFile = null
          this.loadDir().catch()
        }).finally(() => {
          loading.close()
        })
      }).catch(() => {
        this.activeFile = null
      })
    },

    async mkdir() {
      const name = prompt('目录名')
      if (!name) return
      await invoke('ssh_sftp_mkdir', {
        sessionId: this.sessionId,
        dir: this.currentDir + '/' + name,
      })
      await this.loadDir()
    },

    async upload() {
      const filePath = await open({title: "Choose File Upload", multiple: false, directory: false})
      const loading = this.$loading({text: "Uploading..."})
      const fileName = filePath.substring(filePath.lastIndexOf(sep) + 1)
      const fileContent = await readFile(filePath);
      invoke('ssh_sftp_write', {
        sessionId: this.sessionId,
        filePath: this.currentDir + '/' + fileName,
        data: fileContent
      }).then(() => {
        this.loadDir().catch()
      }).catch(err=> {
        this.notify.error('Fail:' + err)
      }).finally(()=> {
        loading.close()
      })
    },

    async remove(item) {
      const path = this.currentDir + '/' + item.filename
      if (item.is_dir) {
        await invoke('ssh_sftp_remove_dir', {
          sessionId: this.sessionId,
          dir: path,
        })
      } else {
        await invoke('ssh_sftp_remove_file', {
          sessionId: this.sessionId,
          file: path,
        })
      }
      await this.loadDir()
    },

    goUp() {
      if (this.currentDir === '/') return
      this.currentDir = this.currentDir.replace(/\/[^/]+$/, '') || '/'
      this.loadDir()
    },

    bakHostTab() {
      this.$bus.emit('show-host-list')
    },
    async navigateToPath() {
      try {
        // 尝试加载指定路径
        await this.loadDir();
      } catch (error) {
        this.notify.error('路径不存在或无法访问');
        // 恢复到之前的路径
        this.currentDir = await invoke('ssh_sftp_canonicalize', { 
          sessionId: this.sessionId, 
          filePath: '.' 
        });
        await this.loadDir();
      }
    },
    /**
     * 判断是否为文本文件
     */
    isTextFile(filename) {
      if (!filename) return false;
      const textExts = [
        'txt', 'md', 'json', 'xml', 'html', 'css', 'js', 'ts', 'vue', 
        'py', 'java', 'cpp', 'c', 'h', 'rs', 'go', 'php', 'rb', 'sh',
        'yml', 'yaml', 'ini', 'conf', 'log', 'sql', 'csv'
      ];
      const ext = filename.split('.').pop()?.toLowerCase();
      return textExts.includes(ext);
    },
    /**
     * 编辑文件
     */
    handleEdit() {
      if (!this.activeFile) return;
      
      const filePath = this.currentDir + '/' + this.activeFile.filename;
      this.editingFile = {
        name: this.activeFile.filename,
        path: filePath,
        size: this.activeFile.size
      };
      this.activeFile = null;
    },
    handleCloseEditor() {
      console.log('关闭编辑器');
      try {
        // 直接重置 editingFile 状态
        this.editingFile = null;
        console.log('编辑器已关闭');
      } catch (error) {
        console.error('关闭编辑器时发生错误:', error);
        // 即使出错也要强制重置状态
        this.editingFile = null;
      }
    },
    disconnect() {
      if (this.closed) return;
      this.closed = true;
      this.tabStore.connectClose(this.sessionId);
      invoke("ssh_close", { sessionId: this.sessionId }).catch(() => {});
    },
  },
}
</script>

<style lang="scss" scoped>
@media (min-width: 768px) {
  :deep(.el-drawer){
    &.btt {
      left: 25%;
      width: 50%;
    }
  }
}

.file-manager {
  max-width: 900px;
  margin: auto;
  padding: 12px;
}

/* 顶部 */
.toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  .path {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    .path-input {
      flex: 1;
      padding: 6px 10px;
      border: 1px solid var(--border-color, #e0e0e0);
      border-radius: 4px;
      background-color: var(--bg-color-body, #ffffff);
      color: var(--text-color-body, #333333);
      font-size: 14px;
      &:focus {
        outline: none;
        border-color: var(--el-color-primary);
        box-shadow: 0 0 0 2px rgba(45, 140, 240, 0.2);
      }
    }
  }
  .actions {
    flex: 1;
    text-align: center;
    button {
      margin-right: 6px;
      padding: 6px 12px;
      border: 1px solid var(--border-color, #e0e0e0);
      border-radius: 4px;
      background-color: var(--bg-color-header, #f8f9fa);
      color: var(--text-color-header, #333333);
      cursor: pointer;
      &:hover {
        background-color: var(--el-color-primary-light-9);
        border-color: var(--el-color-primary);
      }
    }
  }
}


/* 列表 */
.file-list {
  height: calc(100vh - 200px);
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
}

.file-item {
  display: flex;
  align-items: center;
  padding: 12px;
  border-bottom: 1px solid #eee;
  cursor: pointer;
  &:hover {
    background: #6a6a6a;
  }
}

.file-editor-container {
  height: calc(100vh - 200px);
  overflow: hidden;
}

/* 深色主题适配 */
[data-theme="dark"] .file-item {
  border-bottom: 1px solid var(--border-color, #333333);
  &:hover {
    background: #333333;
  }
}

.icon {
  margin-right: 10px;
}

.name {
  flex: 1;
  word-break: break-all;
}

.more {
  font-size: 20px;
  color: #999;
}
</style>
