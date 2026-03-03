<template>
  <div class="file-editor">
    <div class="editor-header">
      <div class="file-info">
        <span class="file-name">{{ fileInfo.name }}</span>
        <span class="file-path">{{ fileInfo.path }}</span>
        <span class="file-size">{{ formatFileSize(fileInfo.size) }}</span>
      </div>
      <div class="editor-actions">
        <el-button 
          v-if="hasUnsavedChanges" 
          type="primary" 
          size="small" 
          @click="saveFile"
          :loading="saving"
        >
          {{ $t('common.submit') }}
        </el-button>
        <el-button 
          v-if="hasUnsavedChanges" 
          size="small" 
          @click="discardChanges"
        >
          {{ $t('common.cancel') }}
        </el-button>
        <el-button 
          size="small" 
          @click="downloadFile" 
          :loading="downloading"
        >
          下载
        </el-button>
        <el-switch
          v-model="readOnly"
          size="small"
          active-text="只读"
          inactive-text="编辑"
          style="margin-left: 8px;"
        />
        <el-button 
          size="small" 
          @click.stop="$emit('close')"
        >
          关闭
        </el-button>
      </div>
    </div>
    
    <div class="editor-content" ref="editorContainer">
      <div v-if="loading" class="loading-overlay">
        <div class="loading-text">加载文件内容...</div>
      </div>
      <div v-else ref="monacoEditor" class="monaco-container"></div>
    </div>
  </div>
</template>

<script>
import * as monaco from 'monaco-editor';
import {ref, onMounted, onBeforeUnmount, watch, nextTick} from 'vue';
import {Channel, invoke} from '@tauri-apps/api/core';
import {save} from '@tauri-apps/plugin-dialog';
import {writeFile} from '@tauri-apps/plugin-fs';


export default {
  name: "FileEditor",
  props: {
    fileInfo: {
      type: Object,
      required: true
    },
    sessionId: {
      type: String,
      required: true
    },
    active: {
      type: Boolean,
      default: false
    }
  },
  emits: ['startDownload', 'close'],
  data() {
    return {
      monacoEditor: null,
      editorContainer: null,
      editor: null,
      fileContent: '',
      originalContent: '',
      readOnly: false,
      hasUnsavedChanges: false,
      loading: false,
      saving: false,
      downloading: false
    }
  },
  methods: {
    /**
     * 根据文件扩展名获取语言
     */
    getLanguageFromFilename(filename) {
      const ext = filename.split('.').pop()?.toLowerCase();
      const languageMap = {
        'js': 'javascript',
        'jsx': 'javascript',
        'ts': 'typescript',
        'tsx': 'typescript',
        'json': 'json',
        'html': 'html',
        'htm': 'html',
        'css': 'css',
        'scss': 'scss',
        'less': 'less',
        'md': 'markdown',
        'py': 'python',
        'java': 'java',
        'c': 'c',
        'cpp': 'cpp',
        'h': 'c',
        'hpp': 'cpp',
        'cs': 'csharp',
        'go': 'go',
        'rs': 'rust',
        'php': 'php',
        'rb': 'ruby',
        'sh': 'shell',
        'bash': 'shell',
        'bat': 'bat',
        'ps1': 'powershell',
        'sql': 'sql',
        'xml': 'xml',
        'yaml': 'yaml',
        'yml': 'yaml',
        'toml': 'toml',
        'ini': 'ini',
        'conf': 'plaintext',
        'log': 'plaintext',
        'txt': 'plaintext',
        'vue': 'html'
      };
      return languageMap[ext] || 'plaintext';
    },
    /**
     * 初始化编辑器
     */
    initMonacoEditor() {
      if (!this.$refs.monacoEditor || this.editor) return;
      
      const language = this.getLanguageFromFilename(this.fileInfo.name);
      const initialValue = this.fileContent || '';
      
      console.log('初始化编辑器:', {
        fileContent: initialValue,
        language: language,
        readOnly: this.readOnly
      });
      
      try {
        // 确保编辑器容器存在且有尺寸
        if (!this.$refs.monacoEditor.offsetWidth || !this.$refs.monacoEditor.offsetHeight) {
          console.warn('编辑器容器尺寸为0，等待DOM更新后再初始化');
          setTimeout(() => this.initMonacoEditor(), 100);
          return;
        }
        
        this.editor = monaco.editor.create(this.$refs.monacoEditor, {
          value: initialValue,
          language: language,
          theme: document.documentElement.getAttribute('data-theme') === 'dark' ? 'vs-dark' : 'vs',
          readOnly: this.readOnly,
          automaticLayout: true,
          fontSize: 14,
          lineNumbers: 'on',
          minimap: {
            enabled: true
          },
          scrollBeyondLastLine: false,
          wordWrap: 'on',
          tabSize: 2,
          insertSpaces: true,
          renderWhitespace: 'selection',
          scrollbar: {
            vertical: 'visible',
            horizontal: 'visible',
            verticalScrollbarSize: 12,
            horizontalScrollbarSize: 12
          }
        });
        
        console.log('编辑器初始化成功');
        
        // 监听内容变化
        this.editor.onDidChangeModelContent(() => {
          try {
            const currentValue = this.editor.getValue();
            this.hasUnsavedChanges = currentValue !== this.originalContent;
            console.log('内容变化:', {
              hasUnsavedChanges: this.hasUnsavedChanges,
              currentValue: (currentValue || '').substring(0, 50) + '...',
              originalContent: (this.originalContent || '').substring(0, 50) + '...'
            });
          } catch (error) {
            console.error('处理内容变化时发生错误:', error);
          }
        });
      } catch (error) {
        console.error('编辑器初始化失败:', error);
        // 即使初始化失败，也要确保页面能够正常操作
        this.editor = null;
      }
    },
    /**
     * 加载文件内容
     */
    async loadFileContent() {
      if (!this.active || !this.sessionId) return;
      
      this.loading = true;
      try {
        // 读取文件内容
        const onDownEvent = new Channel();
        let content = '';
        
        onDownEvent.onmessage = async ({ event, data }) => {
          console.log('收到事件:', event, data);
          if (event === 'chunk' && data.data) {
            let chunk = '';
            try {
              // 处理不同格式的数据
              if (data.data instanceof ArrayBuffer) {
                // ArrayBuffer 格式
                chunk = new TextDecoder('utf-8').decode(data.data);
              } else if (Array.isArray(data.data)) {
                // 普通数组格式
                const buffer = new Uint8Array(data.data).buffer;
                chunk = new TextDecoder('utf-8').decode(buffer);
              } else if (typeof data.data === 'string') {
                // 字符串格式
                chunk = data.data;
              }
              console.log('收到数据块:', chunk.length, '字符');
              content += chunk;
            } catch (error) {
              console.error('解码数据时发生错误:', error);
            }
          } else if (event === 'error') {
            console.error('加载文件时发生错误:', data);
          }
        };
        
        try {
          await invoke('ssh_sftp_read', {
            taskId: 'editor_' + Date.now(),
            sessionId: this.sessionId,
            filePath: this.fileInfo.path,
            onDownEvent: onDownEvent
          });
        } catch (error) {
          console.error('加载文件时发生错误:', error);
          this.$notify({
            type: 'error',
            message: '加载文件时发生错误: ' + error
          });
        }
        
        // 确保 content 是字符串类型
        this.fileContent = content || '';
        this.originalContent = content || '';
        
        console.log('文件内容加载完成:', {
          content: this.fileContent,
          length: this.fileContent.length,
          filePath: this.fileInfo.path
        });
        
        // 如果文件内容为空且文件大小不为0，显示警告
        if (!this.fileContent && this.fileInfo.size > 0) {
          this.$notify({
            type: 'warning',
            message: '文件内容为空或加载失败'
          });
        }
        
        // 等待DOM更新后初始化编辑器
        await nextTick();
        if (this.editor) {
          this.editor.setValue(this.fileContent);
          this.hasUnsavedChanges = false;
        } else {
          this.initMonacoEditor();
        }
      } catch (error) {
        console.error('加载文件失败:', error);
        if (typeof error === 'string' && error.includes('UTF-8')) {
          this.$notify({
            type: 'warning',
            message: '无法加载非文本文件，请下载后查看'
          });
        } else {
          this.$notify({
            type: 'error',
            message: '加载文件失败: ' + error
          });
        }
      } finally {
        this.loading = false;
      }
    },
    /**
     * 保存文件
     */
    async saveFile() {
      if (!this.sessionId || !this.editor) {
        console.log('保存失败: 缺少sessionId或editor');
        return;
      }
      
      this.saving = true;
      try {
        const content = this.editor.getValue();
        console.log('准备保存文件:', {
          sessionId: this.sessionId,
          filePath: this.fileInfo.path,
          contentLength: content ? content.length : 0
        });
        
        // 写入文件
        await invoke('ssh_sftp_write', {
          sessionId: this.sessionId,
          filePath: this.fileInfo.path,
          data: new TextEncoder().encode(content)
        });
        
        this.originalContent = content;
        this.hasUnsavedChanges = false;
        console.log('文件保存成功');
        this.$notify({
          type: 'success',
          message: '文件保存成功'
        });
      } catch (error) {
        console.error('保存文件失败:', error);
        if (typeof error === 'string') {
          if (error.includes('权限')) {
            this.$notify({
              type: 'error',
              message: '保存文件失败: 权限不足，请检查文件权限'
            });
          } else {
            this.$notify({
              type: 'error',
              message: '保存文件失败: ' + error
            });
          }
        } else {
          this.$notify({
            type: 'error',
            message: '保存文件失败: 未知错误'
          });
        }
      } finally {
        this.saving = false;
      }
    },
    /**
     * 撤销更改
     */
    discardChanges() {
      if (this.editor) {
        this.editor.setValue(this.originalContent || '');
        this.hasUnsavedChanges = false;
        this.$notify({
          type: 'info',
          message: '已撤销所有更改'
        });
      }
    },
    /**
     * 下载文件
     */
    async downloadFile() {
      if (!this.sessionId) {
        this.$notify({
          type: 'error',
          message: '无法获取连接信息'
        });
        return;
      }
      
      this.downloading = true;
      try {
        // 选择下载位置
        const savePath = await save({title: "Save " + this.fileInfo.name});
        
        if (!savePath) {
          this.downloading = false;
          return; // 用户取消了选择
        }
        
        // 清空文件
        await writeFile(savePath, new Uint8Array([]));
        
        // 下载文件
        const onDownEvent = new Channel();
        onDownEvent.onmessage = async ({ event, data }) => {
          if (event === 'chunk') {
            // 逐步追加文件
            await writeFile(savePath, Uint8Array.from(data.data), {
              append: true,
            });
          }
        };
        
        await invoke('ssh_sftp_read', {
          taskId: 'download_' + Date.now(),
          sessionId: this.sessionId,
          filePath: this.fileInfo.path,
          onDownEvent: onDownEvent
        });
        
        this.$notify({
          type: 'success',
          message: '文件下载成功'
        });
      } catch (error) {
        console.error('下载文件失败:', error);
        this.$notify({
          type: 'error',
          message: '下载文件失败: ' + error
        });
      } finally {
        this.downloading = false;
      }
    },
    /**
     * 格式化文件大小
     */
    formatFileSize(bytes) {
      if (!bytes || bytes === 0) return '-';
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(1024));
      return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
    }
  },
  watch: {
    /**
     * 监听只读模式切换
     */
    readOnly(newValue) {
      if (this.editor) {
        this.editor.updateOptions({ readOnly: newValue });
      }
    },
    /**
     * 监听文件信息变化
     */
    fileInfo: {
      handler: async function() {
        // 当文件信息变化时，重新加载文件内容
        this.fileContent = '';
        this.originalContent = '';
        if (this.active) {
          await this.loadFileContent();
        }
      },
      deep: true
    },
    /**
     * 监听active状态变化
     */
    active: {
      handler: async function(newActive) {
        if (newActive) {
          await this.loadFileContent();
        }
        // 当标签页激活时，重新调整编辑器大小
        if (newActive && this.editor) {
          await nextTick();
          this.editor.layout();
        }
      },
      immediate: true
    }
  },
  mounted() {
    // 配置 Monaco Editor 的 web worker 支持
    window.MonacoEnvironment = {
      // 禁用 web worker，避免 CORS 问题
      getWorker: function (_moduleId, _label) {
        return {
          postMessage: function () {},
          addEventListener: function () {},
          removeEventListener: function () {}
        };
      }
    };
    
    if (this.active) {
      this.loadFileContent();
    }
  },
  beforeUnmount() {
    // 简化清理逻辑，避免在关闭时执行可能导致卡住的操作
    if (this.editor) {
      try {
        // 不调用 dispose，直接设置为 null
        this.editor = null;
        console.log('编辑器实例已清理');
      } catch (error) {
        console.error('清理编辑器实例时发生错误:', error);
      }
    }
  }
};
</script>

<style scoped lang="scss">
.file-editor {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-color-body, #ffffff);
}

.editor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: var(--bg-color-header, #f8f9fa);
  border-bottom: 1px solid var(--border-color, #e0e0e0);
  flex-shrink: 0;
  z-index: 10;
  position: relative;
}

.file-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.file-name {
  font-weight: 600;
  font-size: 14px;
  color: var(--el-color-primary);
}

.file-path {
  font-size: 12px;
  color: var(--text-color-sub, #666666);
  font-family: monospace;
}

.file-size {
  font-size: 11px;
  color: var(--text-color-sub, #666666);
}

.editor-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.editor-content {
  flex: 1;
  overflow: hidden;
  position: relative;
  min-height: 0;
  z-index: 1;
}

.monaco-container {
  width: 100%;
  height: 100%;
}

.loading-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(255, 255, 255, 0.8);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 100;
}

.loading-text {
  font-size: 14px;
  color: var(--el-color-primary);
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
  100% {
    opacity: 1;
  }
}

/* 深色主题适配 */
[data-theme="dark"] .loading-overlay {
  background-color: rgba(0, 0, 0, 0.8);
}

[data-theme="dark"] .loading-text {
  color: var(--el-color-primary);
}

/* 深色主题适配 */
[data-theme="dark"] .file-editor {
  background: var(--bg-color-body, #1e1e1e);
}

[data-theme="dark"] .editor-header {
  background: var(--bg-color-header, #525252);
  border-bottom: 1px solid var(--border-color, #333333);
}

[data-theme="dark"] .file-name {
  color: var(--el-color-primary);
}

[data-theme="dark"] .file-path,
[data-theme="dark"] .file-size {
  color: var(--text-color-sub, #94a3b8);
}
</style>