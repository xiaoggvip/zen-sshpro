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
          {{ $t('fileEditor.download') }}
        </el-button>
        <el-switch
          v-model="readOnly"
          size="small"
          :active-text="$t('fileEditor.readOnly')"
          :inactive-text="$t('fileEditor.edit')"
          style="margin-left: 8px;"
        />
        <el-button 
          size="small" 
          @click.stop="$emit('close')"
        >
          {{ $t('fileEditor.close') }}
        </el-button>
      </div>
    </div>
    
    <div class="editor-content" ref="editorContainer">
      <div v-if="loading" class="loading-overlay">
        <div class="loading-text">{{ $t('fileEditor.loading') }}</div>
      </div>
      <div v-show="!loading" ref="monacoEditor" class="monaco-container"></div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import * as monaco from 'monaco-editor'
import { Channel, invoke } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'
import { ElMessage } from 'element-plus'

const props = defineProps({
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
})

const emit = defineEmits(['startDownload', 'close'])

// 状态管理
const monacoEditor = ref(null)
const editorContainer = ref(null)
let editor = null
const fileContent = ref('')
const originalContent = ref('')
const readOnly = ref(false)
const hasUnsavedChanges = ref(false)
const loading = ref(false)
const saving = ref(false)
const downloading = ref(false)

// 根据文件扩展名获取语言
function getLanguageFromFilename(filename) {
  const ext = filename.split('.').pop()?.toLowerCase()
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
  }
  return languageMap[ext] || 'plaintext'
}

// 初始化编辑器
function initMonacoEditor() {
  if (!monacoEditor.value || editor) return
  
  const language = getLanguageFromFilename(props.fileInfo.name);
  
  try {
    editor = monaco.editor.create(monacoEditor.value, {
      value: fileContent.value,
      language: language,
      theme: document.documentElement.getAttribute('data-theme') === 'dark' ? 'vs-dark' : 'vs',
      readOnly: readOnly.value,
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
    
    console.log('编辑器初始化成功:', editor);
    
    // 监听内容变化
    editor.onDidChangeModelContent(() => {
      hasUnsavedChanges.value = true;
    });
  } catch (error) {
    console.error('编辑器初始化失败:', error);
  }
}

// 加载文件内容
async function loadFileContent() {
  if (!props.active || !props.sessionId) return
  
  loading.value = true
  try {
    // 读取文件内容
    const onDownEvent = new Channel()
    const chunks = []
    
    onDownEvent.onmessage = async ({ event, data }) => {
      if (event === 'chunk' && data.data) {
        let chunk = ''
        try {
          if (data.data instanceof ArrayBuffer) {
            chunk = new TextDecoder('utf-8').decode(data.data)
          } else if (Array.isArray(data.data)) {
            const buffer = new Uint8Array(data.data).buffer
            chunk = new TextDecoder('utf-8').decode(buffer)
          } else if (typeof data.data === 'string') {
            chunk = data.data
          }
          chunks.push(chunk)
        } catch (error) {
          console.error('解码数据时发生错误:', error)
        }
      } else if (event === 'error') {
        console.error('加载文件时发生错误:', data)
      }
    }
    
    try {
      await invoke('ssh_sftp_read', {
        taskId: 'editor_' + Date.now(),
        sessionId: props.sessionId,
        filePath: props.fileInfo.path,
        onDownEvent: onDownEvent
      })
    } catch (error) {
      console.error('加载文件时发生错误:', error)
      throw error
    }
    
    const content = chunks.join('')
    fileContent.value = content || ''
    originalContent.value = content || ''
    
    // 等待DOM更新后初始化编辑器
    await nextTick()
    if (editor) {
      editor.setValue(content)
      hasUnsavedChanges.value = false
    } else {console.log('initMonacoEditor');
      initMonacoEditor()
    }
  } catch (error) {
      console.error('加载文件失败:', error)
      if (typeof error === 'string' && error.includes('UTF-8')) {
        ElMessage.warning($t('fileEditor.nonTextFile'))
      } else {
        ElMessage.error($t('fileEditor.loadError') + error)
      }
    } finally {
    loading.value = false
  }
}

// 保存文件
async function saveFile() {
  if (!props.sessionId || !editor) return
  
  saving.value = true
  try {
    const content = editor.getValue()
    const encodedData = new TextEncoder().encode(content)
    
    await invoke('ssh_sftp_write', {
      sessionId: props.sessionId,
      filePath: props.fileInfo.path,
      data: encodedData
    })
    
    originalContent.value = content
    hasUnsavedChanges.value = false
    ElMessage.success($t('fileEditor.saveSuccess'))
  } catch (error) {
    console.error('保存文件失败:', error)
    if (typeof error === 'string') {
      if (error.includes('权限')) {
        ElMessage.error($t('fileEditor.saveErrorPermission'))
      } else {
        ElMessage.error($t('fileEditor.saveError') + error)
      }
    } else {
      ElMessage.error($t('fileEditor.saveErrorUnknown'))
    }
  } finally {
    saving.value = false
  }
}

// 撤销更改
function discardChanges() {
  if (editor && originalContent.value) {
    editor.setValue(originalContent.value)
    hasUnsavedChanges.value = false
    ElMessage.info($t('fileEditor.discardChanges'))
  }
}

// 下载文件
async function downloadFile() {
  if (!props.sessionId) {
    ElMessage.error($t('fileEditor.noConnectionInfo'))
    return
  }
  
  downloading.value = true
  try {
    // 选择下载位置
    const savePath = await save({title: "Save " + props.fileInfo.name})
    
    if (!savePath) {
      downloading.value = false
      return // 用户取消了选择
    }
    
    // 清空文件
    await writeFile(savePath, new Uint8Array([]))
    
    // 下载文件
    const onDownEvent = new Channel()
    onDownEvent.onmessage = async ({ event, data }) => {
      if (event === 'chunk') {
        // 逐步追加文件
        await writeFile(savePath, Uint8Array.from(data.data), {
          append: true,
        })
      }
    }
    
    await invoke('ssh_sftp_read', {
      taskId: 'download_' + Date.now(),
      sessionId: props.sessionId,
      filePath: props.fileInfo.path,
      onDownEvent: onDownEvent
    })
    
    ElMessage.success($t('fileEditor.downloadSuccess'))
  } catch (error) {
    console.error('下载文件失败:', error)
    ElMessage.error($t('fileEditor.downloadError') + error)
  } finally {
    downloading.value = false
  }
}

// 格式化文件大小
function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '-'
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i]
}

// 监听只读模式切换
watch(() => readOnly.value, (newValue) => {
  if (editor) {
    editor.updateOptions({ readOnly: newValue })
  }
})

// 监听active状态变化
watch(() => props.active, async (newActive) => {
  if (newActive && !fileContent.value) {
    await loadFileContent()
  }
  // 当标签页激活时，重新调整编辑器大小
  if (newActive && editor) {
    await nextTick()
    editor.layout()
  }
})

// 组件挂载时加载文件
onMounted(async () => {
  if (props.active) {
    await loadFileContent()
  }
})

// 组件卸载时销毁编辑器
onBeforeUnmount(() => {
  if (editor) {
    editor.dispose()
    editor = null
  }
})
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