<template>
  <div class="common-commands-container">
    <!-- 工具栏 -->
    <div class="toolbar">
      <button type="button" @click="addCommand" class="ant-btn ant-btn-primary" :title="$t('commonCommands.addCommand')">
        ➕️
      </button>
      <button type="button" @click="addDirectory" class="ant-btn" :title="$t('commonCommands.addDirectory')">
        📁
      </button>
      <button type="button" @click="expandAll" class="ant-btn" :title="$t('commonCommands.expandAll')">
      🔽
      </button>
      <button type="button" @click="collapseAll" class="ant-btn" :title="$t('commonCommands.collapseAll')">
      🔼
      </button>
    </div>
    
    <!-- 命令树 -->
    <div class="commands-tree">
      <div v-if="!treeData || treeData.length === 0" class="no-commands">
        {{ $t('commonCommands.noCommands') }}
      </div>
      <div v-else class="tree-container">
        <div v-for="item in treeData" :key="item.id" class="tree-item">
          <div
            :item="item"
            :expanded="expandedNodes.includes(item.id)"
            @toggle="toggleNode"
            @execute="executeCommand"
            @edit="editItem"
            @delete="deleteItem"
          >
            <!-- 目录节点 -->
            <div v-if="item.type === 'directory'" class="tree-node">
              <div class="node-content" @click="toggleNode(item.id)">
                <span class="node-icon">{{ expandedNodes.includes(item.id) ? '▼' : '▶' }}</span>
                <span class="node-name">{{ item.name }}</span>
                <div class="node-actions">
                  <button type="button" @click.stop="editItem(item)" class="node-action-btn" title="编辑">✏️</button>
                  <button type="button" @click.stop="deleteItem(item.id)" class="node-action-btn" title="删除">🗑️</button>
                </div>
              </div>
              <div v-if="expandedNodes.includes(item.id) && item.children && item.children.length > 0" class="node-children">
                <div v-for="child in item.children" :key="child.id" class="child-item">
                  <div class="tree-node">
                    <div class="node-content flex-column" @click="executeCommand(child)">
                      <div class="node-header">
                        <span class="node-icon">▫️</span>
                        <span class="node-name">{{ child.name }}</span>
                        <div class="node-actions">
                          <button type="button" @click.stop="editItem(child)" class="node-action-btn" title="编辑">✏️</button>
                          <button type="button" @click.stop="deleteItem(child.id)" class="node-action-btn" title="删除">🗑️</button>
                        </div>
                      </div>
                      <div class="node-command">{{ child.command }}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <!-- 命令节点 -->
            <div v-else-if="item.type === 'command'" class="tree-node">
              <div class="node-content flex-column" @click="executeCommand(item)">
                <div class="node-header">
                  <span class="node-icon">▫️</span>
                  <span class="node-name">{{ item.name }}</span>
                  <div class="node-actions">
                    <button type="button" @click.stop="editItem(item)" class="node-action-btn" title="编辑">✏️</button>
                    <button type="button" @click.stop="deleteItem(item.id)" class="node-action-btn" title="删除">🗑️</button>
                  </div>
                </div>
                <div class="node-command">{{ item.command }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    
    <!-- 对话框 -->
    <div v-if="showDialog" class="edit-dialog">
      <div class="dialog-content">
        <div class="form-item">
          <label>{{ dialogItem.type === 'directory' ? $t('common.name') + ':' : $t('commonCommands.commandName') + ':' }}</label>
          <input type="text" v-model="dialogItem.name" :placeholder="dialogItem.type === 'directory'?$t('common.name'): $t('commonCommands.commandName')" class="ant-input">
        </div>
        <div class="form-item" v-if="dialogItem.type === 'command'">
          <label>{{ $t('commonCommands.commandContent') }}:</label>
          <input type="text" v-model="dialogItem.command" :placeholder="$t('commonCommands.commandContent')" class="ant-input">
        </div>
        <div class="form-item" v-if="dialogItem.type === 'command'">
          <label>{{ $t('commonCommands.selectGroup') }}:</label>
          <select v-model="dialogItem.directoryId" class="ant-input">
            <option value="">{{ $t('commonCommands.noGroup') }}</option>
            <option v-for="dir in getDirectories()" :key="dir.id" :value="dir.id">
              {{ dir.name }}
            </option>
          </select>
        </div>
        <div class="dialog-actions">
          <button type="button" @click="showDialog = false" class="ant-btn">{{ $t('common.cancel') }}</button>
          <button type="button" @click="saveDialog" class="ant-btn ant-btn-primary">{{ $t('common.submit') }}</button>
        </div>
      </div>
    </div>
    
    <!-- 遮罩层 -->
    <div v-if="showDialog" class="overlay" @click="closeDialog"></div>
    
  </div>
</template>

<script>
import {appConfigStore} from "@/store.js";
import {invoke} from "@tauri-apps/api/core";

export default {
  name: "CommonCommands",
  props: {
    sessionId: {
      type: String,
      default: ''
    }
  },
  data() {
    return {
      treeData: [],
      expandedNodes: [],
      dialogItem: {
        id: '',
        type: '',
        name: '',
        command: '',
        directoryId: ''
      },
      dialogMode: '', // 'add-command', 'edit'
      showDialog: false,
      configStore: appConfigStore()
    };
  },
  mounted() {
    // 加载命令
    this.loadCommands();
  },
  methods: {
    /**
     * 加载命令列表
     */
    loadCommands() {
      try {
        // 确保configStore存在
        if (this.configStore) {
          // 初始化commonCommands数据结构
          if (!this.configStore.commonCommands) {
            this.configStore.commonCommands = { treeData: [] };
          } else if (!this.configStore.commonCommands.treeData) {
            this.configStore.commonCommands.treeData = [];
          }
          
          // 加载数据
          this.treeData = this.configStore.commonCommands.treeData;
          // 默认全展开
          this.expandAllNodes();
        } else {
          this.treeData = [];
        }
      } catch (error) {
        console.error('加载命令列表失败:', error);
        this.treeData = [];
        this.expandedNodes = [];
      }
    },
    
    /**
     * 保存命令列表
     */
    saveCommands() {
      try {
        // 确保configStore存在
        if (this.configStore) {
          this.configStore.commonCommands = { treeData: this.treeData };
          // 保存设置但不触发页面刷新
          this.configStore.saveSetting(this.configStore.$state);
          return true;
        }
        return false;
      } catch (error) {
        console.error('保存命令列表失败:', error);
        return false;
      }
    },
    
    /**
     * 获取所有分组（目录）
     * @returns {Array} 分组数组
     */
    getDirectories() {
      return this.treeData.filter(item => item.type === 'directory');
    },
    
    /**
     * 添加命令
     */
    addCommand() {
      // 重置对话框数据
      this.dialogItem = {
        id: '',
        type: 'command',
        name: '',
        command: '',
        directoryId: ''
      };
      // 设置对话框模式
      this.dialogMode = 'add-command';
      // 显示对话框
      this.showDialog = true;
    },
    
    /**
     * 关闭对话框
     */
    closeDialog() {
      this.showDialog = false;
    },
    
    /**
     * 添加目录
     */
    async addDirectory() {
      const name = prompt(this.$t('common.name') + ':');
      if (!name) return;
      
      const newDirectory = {
        id: Date.now().toString(),
        type: 'directory',
        name: name,
        children: []
      };
      
      this.treeData.push(newDirectory);
      this.expandedNodes.push(newDirectory.id);
      
      const success = this.saveCommands();
      
      if (success) {
        this.showMessage(this.$t('commonCommands.directoryAddSuccess'));
      }
    },
    
    /**
     * 编辑项目
     * @param {Object} item 要编辑的项目
     */
    editItem(item) {
      // 查找命令所属的目录
      let directoryId = '';
      if (item.type === 'command') {
        for (const dir of this.treeData) {
          if (dir.type === 'directory' && dir.children) {
            const found = dir.children.find(child => child.id === item.id);
            if (found) {
              directoryId = dir.id;
              break;
            }
          }
        }
      }
      
      this.dialogItem = {
        id: item.id,
        type: item.type,
        name: item.name,
        command: item.command || '',
        directoryId: directoryId
      };
      this.dialogMode = 'edit';
      this.showDialog = true;
    },
    
    /**
     * 保存对话框
     */
    saveDialog() {
      if (this.dialogItem.type === 'directory' && !this.dialogItem.name) {
        this.showMessage(this.$t('commonCommands.pleaseEnterName'));
        return;
      }
      
      if (this.dialogItem.type === 'command' && !this.dialogItem.command) {
        this.showMessage(this.$t('commonCommands.pleaseEnterCommand'));
        return;
      }
      
      if (this.dialogMode === 'add-command') {
        // 处理添加命令
        const command = {
          id: Date.now().toString(),
          type: 'command',
          name: this.dialogItem.name,
          command: this.dialogItem.command
        };
        
        // 根据选择添加命令
        if (!this.dialogItem.directoryId) {
          // 不添加到分组，直接添加到根目录
          this.treeData.push(command);
        } else {
          // 添加到选择的分组
          const selectedDirectory = this.treeData.find(dir => dir.id === this.dialogItem.directoryId);
          if (selectedDirectory) {
            if (!selectedDirectory.children) {
              selectedDirectory.children = [];
            }
            selectedDirectory.children.push(command);
          }
        }
        
        const success = this.saveCommands();
        
        if (success) {
          this.showDialog = false;
          this.showMessage(this.$t('commonCommands.addSuccess'));
        }
      } else if (this.dialogMode === 'edit') {
        // 处理编辑
        if (this.dialogItem.type === 'command') {
          // 处理命令的分组修改
          let currentDirectory = null;
          let currentIndex = -1;
          
          // 查找命令当前所在的位置
          for (const dir of this.treeData) {
            if (dir.type === 'directory' && dir.children) {
              const index = dir.children.findIndex(child => child.id === this.dialogItem.id);
              if (index !== -1) {
                currentDirectory = dir;
                currentIndex = index;
                break;
              }
            }
          }
          
          // 检查是否需要移动命令
          if (currentDirectory) {
            // 从当前目录中移除命令
            currentDirectory.children.splice(currentIndex, 1);
          } else {
            // 命令在根目录，从根目录移除
            const index = this.treeData.findIndex(item => item.id === this.dialogItem.id);
            if (index !== -1) {
              this.treeData.splice(index, 1);
            }
          }
          
          // 根据新的分组选择添加命令
          if (this.dialogItem.directoryId) {
            // 添加到指定分组
            const targetDirectory = this.treeData.find(dir => dir.id === this.dialogItem.directoryId);
            if (targetDirectory) {
              if (!targetDirectory.children) {
                targetDirectory.children = [];
              }
              targetDirectory.children.push({
                id: this.dialogItem.id,
                type: 'command',
                name: this.dialogItem.name,
                command: this.dialogItem.command
              });
            }
          } else {
            // 添加到根目录
            this.treeData.push({
              id: this.dialogItem.id,
              type: 'command',
              name: this.dialogItem.name,
              command: this.dialogItem.command
            });
          }
        } else {
          // 处理目录的编辑
          const updateItem = (items) => {
            for (let i = 0; i < items.length; i++) {
              if (items[i].id === this.dialogItem.id) {
                items[i] = {
                  ...items[i],
                  name: this.dialogItem.name
                };
                return true;
              }
            }
            return false;
          };
          
          updateItem(this.treeData);
        }
        
        const success = this.saveCommands();
        if (success) {
          this.showDialog = false;
          this.showMessage(this.dialogItem.type === 'directory' ? this.$t('commonCommands.directoryEditSuccess') : this.$t('commonCommands.editSuccess'));
        }
      }
    },
    
    /**
     * 删除项目
     * @param {string} id 项目ID
     */
    deleteItem(id) {
      if (!confirm(this.$t('commonCommands.confirmDelete'))) {
        return;
      }
      
      // 查找并删除项目
      const deleteItem = (items) => {
        for (let i = 0; i < items.length; i++) {
          if (items[i].id === id) {
            items.splice(i, 1);
            return true;
          }
          if (items[i].children && items[i].children.length > 0) {
            if (deleteItem(items[i].children)) {
              return true;
            }
          }
        }
        return false;
      };
      
      const deleted = deleteItem(this.treeData);
      if (deleted) {
        // 从展开节点中移除
        this.expandedNodes = this.expandedNodes.filter(nodeId => nodeId !== id);
        
        const success = this.saveCommands();
        if (success) {
          this.showMessage(this.$t('commonCommands.deleteSuccess'));
        }
      }
    },
    
    /**
     * 执行命令
     * @param {string} command 命令内容
     */
    async executeCommand(item) {
	  var command = item.command;
      try {
        // 优先使用传入的sessionId参数
        if (this.sessionId) {
          // 直接使用sessionId执行SSH命令
          try {
            // 参考Terminal.vue的writeCode方法，执行命令
            await invoke('ssh_run_command', { 
              sessionId: this.sessionId, 
              command: command + '\n' 
            });
            this.showMessage('命令执行成功');
            // 触发执行成功回调
            this.$emit('commandexecuted');
          } catch (sshError) {
            this.showMessage('命令执行失败：' + (sshError.message ? sshError.message : sshError), { type: 'error' });
          }
        } else {
            // 不在终端页面，提示用户
            //this.showMessage('请在先连接终端', { type: 'warning' });
			this.editItem(item);
        }
      } catch (error) {
        console.error('执行命令失败:', error);
        this.showMessage('命令执行失败：' + (error.message ? error.message : error), { type: 'error' });
      }
    },
    
    /**
     * 切换节点展开/折叠状态
     * @param {string} nodeId 节点ID
     */
    toggleNode(nodeId) {
      const index = this.expandedNodes.indexOf(nodeId);
      if (index === -1) {
        this.expandedNodes.push(nodeId);
      } else {
        this.expandedNodes.splice(index, 1);
      }
    },
    
    /**
     * 全展开
     */
    expandAll() {
      this.expandedNodes = [];
      this.expandNodesRecursive(this.treeData);
    },
    
    /**
     * 全关闭
     */
    collapseAll() {
      this.expandedNodes = [];
    },
    
    /**
     * 默认全展开节点
     */
    expandAllNodes() {
      this.expandedNodes = [];
      this.expandNodesRecursive(this.treeData);
    },
    
    /**
     * 递归展开节点
     * @param {Array} nodes 节点数组
     */
    expandNodesRecursive(nodes) {
      nodes.forEach(node => {
        if (node.type === 'directory') {
          this.expandedNodes.push(node.id);
          if (node.children && node.children.length > 0) {
            this.expandNodesRecursive(node.children);
          }
        }
      });
    },
    
    /**
     * 显示消息
     * @param {string} message 消息内容
     * @param {Object} options 配置选项
     */
    showMessage(message, options = {}) {console.log(message);
      // 优先使用全局消息服务
      if (this.$notify) {
        this.$notify({
          message: message,
          type: options.type || 'success',
          duration: 2000
        });
      } else {
        alert(message);
      }
    }
  }
};
</script>

<style scoped>
.common-commands-container {
  height: 100%;
  overflow-y: auto;
}
.h3{color: var(--text-color) !important;}
.toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  padding: 8px;
  background: var(--panel-header-bg);
  border-radius: 4px;
}

.commands-tree {
  margin-bottom: 10px;
}

.no-commands {
  padding: 10px;
  background-color: #f5f5f5;
  border-radius: 4px;
  text-align: center;
  color: #999;
}

.tree-container {
  border: 1px solid #e8e8e8;
  border-radius: 4px;
}

.tree-item {
  margin-bottom: 4px;
}

.child-item {
  margin-left: 15px;
}

.tree-node {
  margin-bottom: 2px;
}
.flex-column{flex-direction: column;}
.node-content {
  display: flex;
  align-items: flex-start;
  padding:4px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.2s;
  width: 100%;
  box-sizing: border-box;
}

.node-content:hover {
  background-color: var(--hover-color, rgba(255, 255, 255, 0.1));
}

.node-header {
  display: flex;
  align-items: center;
  width: 100%;
}

.node-icon {
  font-size: 14px;
  flex-shrink: 0;
  margin-right: 8px;
  width: 16px;
}

.node-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  margin-right: 8px;
}

.node-command {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--text-color-sub, #999);
  margin-left: 24px;
  width: calc(100% - 24px);
  font-family: 'Courier New', monospace;
  padding-right: 8px;
  box-sizing: border-box;
}

.node-actions {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
  margin-left: 8px;
}

.node-action-btn {
  border: none;
  background: none;
  cursor: pointer;
  font-size: 12px;
  padding: 2px 4px;
  border-radius: 2px;
  transition: background-color 0.2s;
}

.node-action-btn:hover {
  background-color: #e8e8e8;
}

.node-children {
  margin-top: 4px;
}

.edit-dialog {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: var(--bg-color-body);
  padding: 20px;
  border-radius: 8px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
  z-index: 1001;
  width: 300px;
  max-width: 400px;
  border: 1px solid var(--border-color);
}
.overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
  z-index: 1000;
}

.dialog-actions {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 15px;
  border-top: 1px solid var(--border-color);
}

.form-item {
  margin-bottom: 15px;
  text-align:left;
}

.form-item label {
  display: block;
  margin-bottom: 8px;
  color: var(--text-color-body);
  font-weight: 500;
  font-size: 14px;
  text-align:left;
}

.form-item .ant-input {
  padding: 8px 12px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  background-color: var(--bg-color-body);
  color: var(--text-color-body);
  transition: border-color 0.3s ease;
}

.form-item .ant-input:focus {
  outline: none;
  border-color: var(--primary-color, #1890ff);
  box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
}

/* 响应式设计 */
@media (max-width: 768px) {
  .edit-dialog {
    padding: 15px;
    width: 60%;
  }
  
  .form-item {
    margin-bottom: 12px;
  }
  
  .form-item label {
    font-size: 13px;
  }
  
  .form-item .ant-input {
    padding: 6px 10px;
  }
  
  .dialog-actions {
    margin-top: 15px;
    padding-top: 10px;
  }
}

.ant-btn {
  padding: 6px 12px;
  border-radius: 4px;
  background-color: var(--bg-color-body);
  color: var(--text-color-body);
  border: 1px solid var(--border-color);
  cursor: pointer;
  transition: all 0.3s ease;
  font-size: 14px;
}

.ant-btn:hover {
  border-color: var(--primary-color, #1890ff);
  color: var(--primary-color, #1890ff);
}

.ant-btn-primary {
  background-color: var(--primary-color, #1890ff);
  color: white;
  border-color: var(--primary-color, #1890ff);
}

.ant-btn-primary:hover {
  background-color: rgba(24, 144, 255, 0.9);
  border-color: rgba(24, 144, 255, 0.9);
  color: white;
}

/* 工具栏按钮样式 */
.toolbar .ant-btn {
  padding: 8px 12px;
  font-size: 16px;
  min-width: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .ant-btn {
    padding: 5px 10px;
    font-size: 13px;
  }
  
  .toolbar .ant-btn {
    padding: 6px 8px;
    font-size: 14px;
    min-width: 32px;
  }
}


</style>