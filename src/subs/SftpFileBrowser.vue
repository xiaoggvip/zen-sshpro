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
        <button @click="createFile">📄 create</button>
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
            @click="open(item, $event)"
            @contextmenu.prevent="showContextMenu($event, item)"
            @touchstart="handleTouchStart($event, item)"
            @touchend="handleTouchEnd"
        >
      <span class="icon">
        {{ item.is_dir ? '📁' : '📄' }}
      </span>
          <span class="name">{{ item.filename }}</span>
          <span class="file-info">
            <span class="size">{{ item.is_dir ? '-' : formatFileSize(item.size) }}</span>
            <span class="modified">{{ item.modified }}</span>
            <span class="permissions">{{ item.permissions }}</span>
          </span>
          <span v-if="!item.is_dir" class="more">⋯</span>
        </li>
      </ul>
    </el-scrollbar>



    <!-- 右键菜单 -->
    <div
      v-if="contextMenuVisible"
      class="context-menu"
      :style="{ top: contextMenuTop + 'px', left: contextMenuLeft + 'px' }"
      @click.stop
    >
      <div v-if="!contextMenuFile.is_dir && isTextFile(contextMenuFile.filename)" class="menu-item" @click="handleEditFromContext">
        编辑
      </div>
      <div class="menu-item" @click="handleDownloadFromContext">
        下载
      </div>
      <div class="menu-item" @click="copyFullPath">
        复制完整路径
      </div>
      <div class="menu-item" @click="handleDeleteFromContext">
        删除
      </div>
    </div>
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
      editingFile: null,
      downloadShow: false, downloadProgress: 0,
      // 右键菜单相关
      contextMenuVisible: false,
      contextMenuTop: 0,
      contextMenuLeft: 0,
      contextMenuFile: null,
      // 长按相关
      touchTimer: null,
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

    async open(item, event) {
      if (item.is_dir) {
        this.currentDir =
            this.currentDir.replace(/\/$/, '') +
            '/' +
            item.filename
        await this.loadDir()
      } else if (this.isTextFile(item.filename)) {
        // 直接打开文本文件进行编辑
        const filePath = this.currentDir + '/' + item.filename;
        this.editingFile = {
          name: item.filename,
          path: filePath,
          size: item.size
        };
      } else {
        // 对于非文本文件，显示右键菜单
        this.contextMenuFile = item;
        
        // 获取菜单元素的预估宽度和高度
        const menuWidth = 150; // 预估菜单宽度
        const menuHeight = 200; // 预估菜单高度
        
        // 计算菜单位置，确保不超出屏幕边缘
        let top = event ? event.clientY : 100;
        let left = event ? event.clientX : 100;
        
        // 检查右侧边界
        if (left + menuWidth > window.innerWidth) {
          left = window.innerWidth - menuWidth - 10;
        }
        
        // 检查底部边界
        if (top + menuHeight > window.innerHeight) {
          top = window.innerHeight - menuHeight - 10;
        }
        
        // 确保菜单在屏幕内
        top = Math.max(10, top);
        left = Math.max(10, left);
        
        this.contextMenuTop = top;
        this.contextMenuLeft = left;
        this.contextMenuVisible = true;
        
        // 点击其他地方关闭右键菜单
        setTimeout(() => {
          document.addEventListener('click', this.closeContextMenu);
        }, 0);
      }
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
    
    // 格式化文件大小
    formatFileSize(bytes) {
      if (!bytes || bytes === 0) return '-';
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(1024));
      return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
    },
    
    // 显示右键菜单
    showContextMenu(event, file) {
      this.contextMenuFile = file;
      
      // 获取菜单元素的预估宽度和高度
      const menuWidth = 150; // 预估菜单宽度
      const menuHeight = 200; // 预估菜单高度
      
      // 计算菜单位置，确保不超出屏幕边缘
      let top = event.clientY;
      let left = event.clientX;
      
      // 检查右侧边界
      if (left + menuWidth > window.innerWidth) {
        left = window.innerWidth - menuWidth - 10;
      }
      
      // 检查底部边界
      if (top + menuHeight > window.innerHeight) {
        top = window.innerHeight - menuHeight - 10;
      }
      
      // 确保菜单在屏幕内
      top = Math.max(10, top);
      left = Math.max(10, left);
      
      this.contextMenuTop = top;
      this.contextMenuLeft = left;
      this.contextMenuVisible = true;
      
      // 点击其他地方关闭右键菜单
      setTimeout(() => {
        document.addEventListener('click', this.closeContextMenu);
      }, 0);
    },
    
    // 关闭右键菜单
    closeContextMenu() {
      this.contextMenuVisible = false;
      document.removeEventListener('click', this.closeContextMenu);
    },
    
    // 长按开始
    handleTouchStart(event, file) {
      this.touchTimer = setTimeout(() => {
        this.contextMenuFile = file;
        const rect = event.target.getBoundingClientRect();
        
        // 获取菜单元素的预估宽度和高度
        const menuWidth = 150; // 预估菜单宽度
        const menuHeight = 200; // 预估菜单高度
        
        // 计算菜单位置，确保不超出屏幕边缘
        let top = rect.top + rect.height / 2;
        let left = rect.left + rect.width / 2;
        
        // 检查右侧边界
        if (left + menuWidth > window.innerWidth) {
          left = window.innerWidth - menuWidth - 10;
        }
        
        // 检查底部边界
        if (top + menuHeight > window.innerHeight) {
          top = window.innerHeight - menuHeight - 10;
        }
        
        // 确保菜单在屏幕内
        top = Math.max(10, top);
        left = Math.max(10, left);
        
        this.contextMenuTop = top;
        this.contextMenuLeft = left;
        this.contextMenuVisible = true;
        
        // 点击其他地方关闭右键菜单
        setTimeout(() => {
          document.addEventListener('click', this.closeContextMenu);
        }, 0);
      }, 500);
    },
    
    // 长按结束
    handleTouchEnd() {
      if (this.touchTimer) {
        clearTimeout(this.touchTimer);
        this.touchTimer = null;
      }
    },
    
    // 从右键菜单编辑文件
    handleEditFromContext() {
      if (!this.contextMenuFile) return;
      
      const filePath = this.currentDir + '/' + this.contextMenuFile.filename;
      this.editingFile = {
        name: this.contextMenuFile.filename,
        path: filePath,
        size: this.contextMenuFile.size
      };
      this.closeContextMenu();
    },
    
    // 从右键菜单下载文件
    async handleDownloadFromContext() {
      if (!this.contextMenuFile) return;
      
      const serverFilePath = this.currentDir + '/' + this.contextMenuFile.filename
      const fileName = this.contextMenuFile.filename
      this.closeContextMenu();
      
      const savePath = await save({title: "Save " + fileName})
      if (!savePath) {
        return // 用户取消了选择
      }
      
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
    
    // 从右键菜单删除文件
    handleDeleteFromContext() {
      if (!this.contextMenuFile) return;
      
      this.$confirm("确认删除该文件？", {showClose: false}).then(rv => {
        const loading = this.$loading({})
        const path = this.currentDir + '/' + this.contextMenuFile.filename;
        
        let promise;
        if (this.contextMenuFile.is_dir) {
          promise = invoke('ssh_sftp_remove_dir', {
            sessionId: this.sessionId,
            dir: path,
          })
        } else {
          promise = invoke('ssh_sftp_remove_file', {
            sessionId: this.sessionId,
            file: path,
          })
        }
        
        promise.then(_ => {
          this.closeContextMenu();
          this.loadDir().catch()
        })
        .catch(err => {
          console.error('删除失败:', err)
          this.notify.error('删除失败: ' + err)
        })
        .finally(() => {
          loading.close()
        })
      }).catch(() => {
        this.closeContextMenu();
      })
    },
    
    // 新增创建文件功能
    async createFile() {
      const name = prompt('文件名');
      if (!name) return;
      const filePath = this.currentDir + '/' + name;
      
      // 创建空文件
      await invoke('ssh_sftp_write', {
        sessionId: this.sessionId,
        filePath: filePath,
        data: []
      });
      await this.loadDir();
    },
    
    // 复制完整路径
    copyFullPath() {
      if (!this.contextMenuFile) return;
      const fullPath = this.currentDir + '/' + this.contextMenuFile.filename;
      navigator.clipboard.writeText(fullPath)
        .then(() => {
          this.notify({message: '路径已复制到剪贴板', type: 'success'});
        })
        .catch(err => {
          console.error('复制失败:', err);
          this.notify.error('复制失败: ' + err);
        });
      this.closeContextMenu();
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

/* 移动端适配 */
@media (max-width: 767px) {
  .file-manager {
    max-width: 100%;
    padding: 8px;
  }
  
  .toolbar {
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      button {
        margin-right: 0;
        padding: 4px 8px;
        font-size: 12px;
        flex: 1;
        min-width: 60px;
      }
    }
  }
  
  .file-item {
    padding: 8px;
  }
  
  .file-info {
    gap: 8px;
    font-size: 10px;
    .size {
      min-width: 50px;
    }
    .modified {
      display: none;
    }
    .permissions {
      display: none;
    }
  }
  
  .file-list {
    height: calc(100vh - 180px);
  }
  
  .file-editor-container {
    height: calc(100vh - 180px);
  }
}

/* 小屏幕移动端适配 */
@media (max-width: 480px) {
  .file-info {
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    .size {
      min-width: auto;
    }
  }
  
  .toolbar {
    .actions {
      button {
        flex: 1;
        min-width: 50px;
        padding: 4px;
        font-size: 11px;
      }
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
      padding: 6px;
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
  align-items: flex-start;
  padding: 12px;
  border-bottom: 1px solid #eee;
  cursor: pointer;
  transition: background-color 0.2s ease;
  &:hover {
    background: #f5f5f5;
  }
  /* 触摸反馈 */
  &:active {
    background: #e0e0e0;
  }
}

/* 移动端文件项优化 */
@media (max-width: 767px) {
  .file-item {
    padding: 10px 8px;
  }
}

/* 深色主题适配 */
[data-theme="dark"] .file-item {
  border-bottom: 1px solid var(--border-color, #333333);
  &:hover {
    background: #333333;
  }
  &:active {
    background: #444444;
  }
}

.file-info {
  display: flex;
  gap: 16px;
  margin-left: auto;
  font-size: 12px;
  color: #666;
  white-space: nowrap;
  
  .size {
    min-width: 80px;
  }
  
  .modified {
    min-width: 60px;
  }
  
  .permissions {
    min-width: 60px;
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
  &:active {
    background: #444444;
  }
}

[data-theme="dark"] .file-info {
  color: #94a3b8;
}

.icon {
  margin-right: 10px;
  font-size: 16px;
}

.name {
  flex: 1;
  word-break: break-all;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-color-body, #333333);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  line-height: 1.4;
  max-height: 2.8em;
}

/* 移动端 filename 优化 */
@media (max-width: 767px) {
  .name {
    font-size: 13px;
    -webkit-line-clamp: 1;
    max-height: 1.4em;
  }
}

@media (max-width: 480px) {
  .name {
    font-size: 12px;
  }
}

/* 深色主题适配 */
[data-theme="dark"] .name {
  color: var(--text-color-body, #e0e0e0);
}

.more {
  font-size: 20px;
  color: #999;
  margin-left: 8px;
}

/* 右键菜单样式 */
.context-menu {
  position: fixed;
  background: var(--bg-color-body, #ffffff);
  border: 1px solid var(--border-color, #e0e0e0);
  border-radius: 4px;
  box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.1);
  z-index: 1000;
  min-width: 120px;
  
  .menu-item {
    padding: 8px 12px;
    cursor: pointer;
    &:hover {
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
    }
  }
}

/* 深色主题适配 */
[data-theme="dark"] .context-menu {
  background: var(--bg-color-body, #1e1e1e);
  border: 1px solid var(--border-color, #333333);
  box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.3);
  
  .menu-item {
    &:hover {
      background: #333333;
    }
  }
}
</style>
