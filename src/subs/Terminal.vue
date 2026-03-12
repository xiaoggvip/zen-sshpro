<template>
  <div class="terminal-container" ref="container">
    <div ref="terminal" class="my-terminal" :style="termStyle"></div>

    <!-- 右侧浮动菜单栏 -->
    <div class="floating-menu right-menu" 
         :class="{ 'menu-open': menuOpen }"
         :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }">
      <!-- 菜单头部 - 可拖拽区域 -->
      <div class="menu-header" v-if="!menuOpen" @mousedown="startDrag">
        <div class="menu-toggle" @click="toggleMenu">
          <span class="menu-icon">☰</span>
        </div>
      </div>
      
      <!-- 菜单内容 -->
      <div class="menu-content" v-show="menuOpen">
        <!-- 左侧菜单图标 -->
        <div class="menu-items">
          <!-- 动态生成菜单项 -->
      
		  <!-- 菜单头部 - 可拖拽区域（打开状态） -->
		  <div class="menu-header" @mousedown="startDrag">
			<div class="menu-toggle" @click="toggleMenu">
			  <span class="menu-icon">☰</span>
			</div>
		  </div>
          <div 
            v-for="item in menuItems" 
            :key="item.id"
            class="menu-item"
            :class="{active: item.id==isMenuItemActive}"
            :title="($t(item.title) || item.title)"
            @click="handleMenuAction(item)"
          >
            <span class="item-icon">{{ item.icon }}</span>
          </div>
          
        </div>
        
        <!-- 右侧选项卡内容 -->
        <div class="menu-tab-content" v-show="showPortForwardPanel">
          <port-forward 
            :session-id="sessionId"
            @forward-added="handleForwardSuccess"
            @forward-closed="handleForwardClosed"
          />
        </div>
        <div class="menu-tab-content" v-show="showCommonCommandsPanel">
          <common-commands :session-id="sessionId" @commandexecuted="onCommandExecuted" />
        </div>
      </div>
    </div>

    <!-- 移动端自定义键盘 -->
    <div v-if="enableKeyboard" class="footer-keyboard" v-show="showKeyboard">
      <keyboard @press="pressKeyboard" @click.stop="()=>{}"/>
    </div>

    <div v-if="showAutocomplete.show && filteredCommands.length>0" class="show-autocomplete" :style="showAutocomplete">
      <div v-for="command in filteredCommands" :key="command.id" @click="selectCommand(command.command)" class="autocomplete-item">
        <div class="command-name">{{ command.name }}</div>
        <div class="command-content">{{ command.command }}</div>
      </div>
    </div>
  </div>
</template>

<script>
import {Channel, invoke} from "@tauri-apps/api/core";
import {writeText} from '@tauri-apps/plugin-clipboard-manager';
import {Terminal} from "@xterm/xterm";
import {FitAddon} from "@xterm/addon-fit";
import {ProgressAddon} from "@xterm/addon-progress";
import {SearchAddon} from '@xterm/addon-search';
import Keyboard from "@/mobile/keyboard.vue";
import PortForward from "@/components/PortForward.vue";
import CommonCommands from "./CommonCommands.vue";
import {useTabsStore, appConfigStore} from "@/store.js";
import {isMobile} from "@/commons.js";
import XtermTheme from "@/utils/XtermTheme.ts";
import {getCommonCommands, getWindowsCommands, getMacOSCommands} from "@/services/terminalCommands.js";
const SCROLL_THRESHOLD = 6;  // 最小触发距离
const SCROLL_SPEED = 12;     // 滚动速度（越小越快）

export default {
  name: "Terminal",
  components: {Keyboard, PortForward, CommonCommands},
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
    // 过滤常用命令
    filteredCommands() {
      // 获取通用命令
      const commonCommands = getCommonCommands();
      
      // 获取用户自定义命令
      const configStore = appConfigStore();
      const treeData = configStore.commonCommands?.treeData || [];
      const customCommands = [];
      
      // 递归收集所有自定义命令
      const collectCustomCommands = (items) => {
        items.forEach(item => {
          if (item.type === 'command') {
            customCommands.push(item);
          } else if (item.type === 'directory' && item.children) {
            collectCustomCommands(item.children);
          }
        });
      };
      
      collectCustomCommands(treeData);
      
      // 合并所有命令（只包含通用命令和自定义命令，避免系统特定命令在不同终端中显示）
      const commands = [...commonCommands, ...customCommands];
      
      // 根据当前输入过滤命令
      if (this.currenLine) {
        return commands.filter(command => 
          command.name.toLowerCase().includes(this.currenLine.toLowerCase()) || 
          command.command.toLowerCase().includes(this.currenLine.toLowerCase())
        );
      }
      
      return commands;
    }
  },
  data() {
    const tabStore = useTabsStore();
    const mobileStatus = isMobile();
    return {
      tabStore: tabStore,
      closed: false,
	  isMenuItemActive:'',
      term: null, termStyle: { bottom: 0, height: '100vh' },
      showKeyboard: true, enableKeyboard: false,
      currenLine: "", showAutocomplete: {show: false, left: '100px', top: '100px'},
      // 浮动菜单相关
      menuOpen: true,
      showPortForwardPanel: false,
      showCommonCommandsPanel: false,
      isMobile: false,
      menuPosition: { top: 80, right: 10 },
      initialPosition: { top: 80, right: 10 },
      isDragging: false,
      dragStart: { x: 0, y: 0 },
      // 菜单数组
      menuItems: [],
      // 端口转发相关
      portForwards: [],
      showPortForward: false,
      forwardConfig: {
        local_host: '127.0.0.1',
        local_port: 0,
        remote_host: '',
        remote_port: 22,
      },

    }
  },
  watch: {
    showKeyboard(){
      this.updateTerminalSize()
    }
  },
  mounted() {
    const mobileStatus = isMobile();
    this.isMobile = mobileStatus;
    
    // 动态构建菜单数组
    this.menuItems = [];
    // 添加端口转发菜单项
    this.menuItems.push({
      id: 'port-forward',
      icon: '🔄',
      title: 'menu.portForward',
      action: 'togglePortForward'
    });
    
    // 添加常用命令菜单项
    this.menuItems.push({
      id: 'common-commands',
      icon: '📋',
      title: 'menu.commonCommands',
      action: 'toggleCommonCommands'
    });
    
    // 在移动端添加虚拟键盘菜单项
    if (mobileStatus) {
      this.menuItems.push({
        id: 'virtual-keyboard',
        icon: '⌨️',
        title: 'menu.virtualKeyboard',
        action: 'toggleVirtualKeyboard'
      });
      this.enableKeyboard = true;
    }
    
    // 关闭按钮永远在最后面
    this.menuItems.push({
      id: 'close',
      icon: '✕',
      title: 'menu.close',
      action: 'toggleMenu'
    });
    
    this.connect().then(() => {
      this.tabStore.connectSuccess(this.sessionId);
      this.$bus.on("ssh_close_" + this.sessionId, () => {
        this.disconnect();
      });
      // 监听主题变化
      this.$bus.on('change-theme', () => {
        this.updateTerminalTheme();
      });
    }).catch(err => {
      this.disconnect();
      this.$notify({
        type: 'warning',
        message: '连接失败:' + err,
      });
    });
  },
  
  beforeUnmount() {
    this.disconnect();
  },
  methods: {

    disconnect() {
      if (this.closed) return;
      this.closed = true;
      this.tabStore.connectClose(this.sessionId);
      invoke("ssh_close", { sessionId: this.sessionId }).catch(() => {});
      this.unbindTouchEvents()
    },
    async connect() {
      // 生成配置信息
      const connectConfig = Object.assign({}, this.session.config)
      connectConfig.configId = this.session.configId
      connectConfig.sessionId = this.session.sessionId
      // 添加终端类型设置，确保支持颜色
      connectConfig.terminalType = 'xterm-256color'
      let fontSize =  14
      // 获取终端主题
      const configStore = appConfigStore();
      const terminalTheme = XtermTheme.getTheme(configStore.terminalTheme) || XtermTheme.getTheme('OneDark');
      
      // 初始化 Terminal https://blog.csdn.net/gitblog_00227/article/details/152856211
      this.term = new Terminal({
        cursorBlink: true,
        fontSize: fontSize,
		touchSelection: true,  // 启用触屏优化选择
		scrollSensitivity: 2,  // 降低滑动灵敏度
		fastScrollSensitivity: 5,

        disableStdin: this.isMobile ?true:false, // 禁用标准输入，使用自定义键盘
        fontFamily: 'Consolas, Monaco, "Courier New", monospace',
        overviewRuler: {
          width: 5,
        },
        cursorStyle: 'bar',
        cursorWidth: 6,             // 当cursorStyle为bar时的宽度
        cursorInactiveStyle: 'bar',
        theme: terminalTheme,
        linkHandler: {}, // 暂不支持
        // 启用颜色支持
        allowTransparency: false,
        convertEol: true,
        // 优化渲染性能
        rendererType: 'webgl',
        // 启用ANSI颜色
        minimumContrastRatio: 1,
        // 启用完整的颜色支持
        colorSupport: true,
        // 启用高对比度颜色
        highContrast: false,
        // 启用UTF-8编码
        encoding: 'utf8'
      });
      this.fitAddon = new FitAddon()
      this.term.loadAddon(this.fitAddon)
      // 进度条扩展
      const progressAddon = new ProgressAddon();
      this.term.loadAddon(progressAddon);
      // 可以在缓冲区里检索，后面可以扩展用户支持
      const searchAddon = new SearchAddon();
      this.term.loadAddon(searchAddon);
      this.term.open(this.$refs.terminal);
      // 禁用输入后，这样可以直接使用内建的软键盘输入
      this.term.textarea.readOnly = true
      // 初始化系统软键盘状态
      this.toggleSystemKeyboard();
      // 将event与Terminal建立连接，监听 SSH 事件
      const onEvent = new Channel();
      onEvent.onmessage = ({ event, data }) => {
        switch (event) {
          case "data":
          case "extendedData":
            this.term.write(data.data);
            break;
          case "eof":
          case "close":
            this.term.write("\r\n[connection closed]\r\n");
            this.term.blur();
            this.disconnect();
            break;
          case "exitStatus":
            this.term.write(`\r\n[process exited with code ${data.exitStatus}]\r\n`);
            break;
          case "exitSignal":
            this.term.write(`\r\n[terminated by signal ${data.signalName}]\r\n`);
            break;
          case "openFailure":
            this.term.write(`\r\n[channel open failed, code=${data.code}]\r\n`);
            break;
          case "forwardSuccess":
            // 端口转发成功
            this.handleForwardSuccess(data);
            break;
          case "forwardClosed":
            // 端口转发关闭
            this.handleForwardClosed(data);
            break;
          default:
            console.debug("ssh event:", event);
        }
      }
      // 正式建立SSH连接
      await invoke("ssh_connect", {
        onEvent: onEvent,
        sessionId: this.sessionId,
        cols: 60,
        rows: 40,
        config: connectConfig
      });
      // Terminal 输入发送给 ssh
      this.term.onData(data => {
        if (this.closed) return;
        invoke('ssh_run_command', {
          sessionId: this.sessionId,
          command: data
        }).catch(err => {
          // TODO 这里的异常如何处理待考虑
        })
      });

      // 调整窗体大小
      await this.$nextTick()
      this.fitAddon.fit()
      invoke('ssh_window_change', {
        sessionId: this.sessionId,
        colWidth: this.term.cols,
        rowHeight: this.term.rows,
      }).catch()
      // Terminal resize 时通知 ssh
      this.term.onResize((event) => {
        invoke('ssh_window_change', {
          sessionId: this.sessionId,
          colWidth: event.cols,
          rowHeight: event.rows,
        }).catch()
      });
      // 监听 Tauri 窗口大小变化
      window.addEventListener('resize', () => {
        this.updateTerminalSize()
      });
      window.visualViewport.addEventListener('resize', () => {
        this.updateTerminalSize()
      });
 
	  // 监听复制事件，自定义复制内容
	this.term.onSelectionChange(() => {
	  const selectedText = this.term.getSelection();
	  if (selectedText) {
		// 自定义处理复制内容
		const processedText = selectedText.replace(/\n/g, '\r\n');
		// 将处理后的文本写入剪贴板
		//navigator.clipboard.writeText(processedText);
		
		writeText(processedText).then(() => {
              this.$notify({
                type: 'success',
                message: '已复制到剪贴板',
                duration: 1500
              });
              // 取消选中
              this.term.clearSelection();
            }).catch(err => {
              this.$notify({
                type: 'error',
                message: '复制到剪贴板失败：' + err,
                duration: 2000
              });
            });
		
		
	  }
	});
	  
	  
      this.term.onKey(({key, domEvent}) => {
        this.handleAutocomplete(key)
      })
      this.updateTerminalSize()
      // 处理触摸事件
      this.bindTouchEvents()
      // 加载现有端口转发
      await this.loadPortForwards();
    },

    pressKeyboard(code) {
      this.writeCode(code)
      this.term.scrollToBottom()
      this.term.focus()
      this.handleAutocomplete(code)
    },
    writeCode(code) {
      invoke('ssh_run_command', {
        sessionId: this.sessionId,
        command: code
      })
    },
    handleAutocomplete(data) {
      switch (data) {
        case '\r':
          this.currenLine = '';
          this.showAutocomplete.show = false;
          break;

        case '\x7f':
          this.currenLine = this.currenLine.slice(0, -1);
          break;

        case '\x03': // Ctrl+C
        case '\x15': // Ctrl+U
          this.currenLine = '';
          this.showAutocomplete.show = false;
          break;

        case '\x17': // Ctrl+W
          this.currenLine = this.currenLine.substring(0, this.currenLine.lastIndexOf(" "))
          break;

        default:
          if (data >= ' ' && data <= '~') {
            this.currenLine += data;
          }
      }

      if (this.currenLine.length > 0) {
        // 检查是否启用了命令提示功能
        const appConfig = appConfigStore();
        if (appConfig.enableCommandHint) {
          // 显示 autocomplete
          let pos = this.calcGetCursorScreenPosition()
          if (pos && pos.pageY) {
            this.showAutocomplete.show = true
            this.showAutocomplete.top = pos.pageY + 'px'
            this.showAutocomplete.left = pos.pageX + 'px'
          }
        }
      } else {
        this.showAutocomplete.show = false
      }
    },
    updateTerminalSize() {
      if (!this.term || !this.fitAddon) return
      const footerHeight = (this.showKeyboard && this.enableKeyboard ? 350 : 0);
      // Terminal 距离底部
      this.termStyle.bottom = footerHeight + 'px';
      this.termStyle.height = footerHeight + 'px';
      this.$nextTick(async () => {
        this.term.focus()
        //this.fitAddon.fit()
        this.term.scrollToBottom()
      })
    },
    async loadPortForwards() {
      try {
        const forwards = await invoke('ssh_list_port_forwards', {
          sessionId: this.sessionId
        });
        if (forwards && forwards.length > 0) {
          this.portForwards = forwards.map((f, idx) => ({
            id: 'pf_' + idx,
            sessionId: this.sessionId,
            channel_id: f.channel_id,
            local_host: f.local_host,
            local_port: f.local_port,
            remote_host: f.remote_host,
            remote_port: f.remote_port,
            state: 'active'
          }));
        }
      } catch (e) {
        console.warn('加载端口转发列表失败:', e);
      }
    },
    handleForwardSuccess(data) {
      console.log('Terminal handleForwardSuccess data:', data);
      const localHost = data.localHost || data.local_host || '127.0.0.1';
      const localPort = data.localPort || data.local_port || 0;
      const remoteHost = data.remoteHost || data.remote_host || '';
      const remotePort = data.remotePort || data.remote_port || 0;
      
      const forward = {
        id: 'pf_' + Math.random().toString(36).substring(2),
        sessionId: this.sessionId,
        channel_id: data.channelId || data.channel_id,
        local_host: localHost,
        local_port: localPort,
        remote_host: remoteHost,
        remote_port: remotePort,
        state: 'active'
      };
      this.portForwards.push(forward);
      this.tabStore.addPortForward(forward);
      console.log('After calling tabStore.addPortForward');
      this.term.write(`\r\n[端口转发已启动: ${localHost}:${localPort} -> ${remoteHost}:${remotePort}]\r\n`);
    },
    handleForwardClosed(data) {
      console.log('handleForwardClosed called with data:', data);
      const channelId = data.channel_id || data.channelId;
      const idx = this.portForwards.findIndex(f => f.channel_id === channelId);
      if (idx >= 0) {
        const pf = this.portForwards[idx];
        this.portForwards.splice(idx, 1);
        this.tabStore.removePortForward(pf.id);
        this.term.write(`\r\n[端口转发已关闭: ${pf.local_host}:${pf.local_port}]\r\n`);
      }
    },
    showPortForwardDialog() {
      this.forwardConfig.local_port = 0;
      this.forwardConfig.remote_host = '';
      this.forwardConfig.remote_port = 22;
      this.showPortForward = true;
    },
    async createPortForward() {
      if (!this.forwardConfig.remote_host) {
        this.$message.warning('请输入远程主机地址');
        return;
      }
      try {
        const result = await invoke('ssh_port_forward', {
          sessionId: this.sessionId,
          localHost: this.forwardConfig.local_host,
          localPort: this.forwardConfig.local_port,
          remoteHost: this.forwardConfig.remote_host,
          remotePort: this.forwardConfig.remote_port,
        });
        this.showPortForward = false;
        // 手动调用 handleForwardSuccess 方法，因为后端没有触发 forwardSuccess 事件
        this.handleForwardSuccess(result);
        this.$message.success('端口转发创建成功');
      } catch (e) {
        this.$message.error('创建端口转发失败: ' + e);
      }
    },
    async closePortForward(pf) {
      try {
        await invoke('ssh_close_port_forward', {
          sessionId: this.sessionId,
          channelId: pf.channel_id,
        });
      } catch (e) {
        this.$message.error('关闭端口转发失败: ' + e);
      }
    },

    /*触摸滚动支持*/
    bindTouchEvents () {
      const el = this.term.element
      if (!el) return
      const doc = el
      doc.addEventListener('touchstart', this.onTouchStart, { passive: true })
      doc.addEventListener('touchmove', this.onTouchMove, { passive: false })
      doc.addEventListener('touchend', this.onTouchEnd, { passive: false })
      // 添加鼠标事件
      doc.addEventListener('mousedown', this.onMouseStart, { passive: true })
      doc.addEventListener('mousemove', this.onTouchMove, { passive: false })
      doc.addEventListener('mouseup', this.onTouchEnd, { passive: false })
      // 添加右键菜单事件
      doc.addEventListener('contextmenu', this.onContextMenu, { passive: false })
      window.term = this.term
    },

    unbindTouchEvents () {
      const el = this.term && this.term.element
      if (!el) return
      const doc = el
      doc.removeEventListener('touchstart', this.onTouchStart)
      doc.removeEventListener('touchmove', this.onTouchMove)
      doc.removeEventListener('touchend', this.onTouchEnd)
      // 移除鼠标事件
      doc.removeEventListener('mousedown', this.onMouseStart)
      doc.removeEventListener('mousemove', this.onTouchMove)
      doc.removeEventListener('mouseup', this.onTouchEnd)
      // 移除右键菜单事件
      doc.removeEventListener('contextmenu', this.onContextMenu)
    },
    fun_clientXY(event, name) {
      if (event[name]) {
        return event[name]
      }
      if (event?.touches?.length) {
        return event.touches[0][name]
      }
    },
    onMouseStart (event) {
      if (event.button === 1) this.onTouchStart(event)
    },
    onTouchStart (event) {
      const clientX = this.fun_clientXY(event, 'clientX')
      const clientY = this.fun_clientXY(event, 'clientY')
      this.lastY = clientY
      this.enScroll = true
      this.longTouchTimeout = setTimeout(() => {
        this.enScroll = false
        this.enSelect = true
        if (this.startSelect) {
          // 第二次拖选
          this.endSelect = this.startSelect
          this.term.select(this.startSelect.col, this.startSelect.row, 5)
        } else {
          // 显示一个开始选择光标
          this.startSelect = this.calcPositionToColRow(clientX, clientY)
          this.term.select(this.startSelect.col, this.startSelect.row, 1)
        }
      }, 1000);
    },
    calcPositionToColRow(clientX, clientY) {
      const x = clientX
      // 调一些位置，方便用户看到
      let y
      if (this.showKeyboard && this.enableKeyboard) {
        y = clientY - 120
      } else {
        y = clientY - 120
      }
      const dims = this.term._core._renderService.dimensions.css;
      const cellWidth = dims.cell.width;
      const cellHeight = dims.cell.height;
      let col = Math.floor(x / cellWidth);
      // 加上当前滚动的行
      let row = Math.floor(y / cellHeight) + this.term.buffer.active.viewportY;
      return {col, row}
    },
    calcCharDistance(a, b) {
      const indexA = a.row * this.term.cols + a.col;
      const indexB = b.row * this.term.cols + b.col;
      return indexB - indexA;
    },
    calcGetCursorScreenPosition() {
      const term = this.term
      if (!term)return null;
      
      const terminalElement = term.element
      if (!terminalElement)return null;
      
      const buffer = term.buffer.active;
      if (!buffer)return null;
      // 确保 viewportY 是有效的
      const viewportY = buffer.viewportY || 0;
      const screenRow = buffer.cursorY - viewportY;
      const screenCol = buffer.cursorX;
      
      // 宽松的屏幕边界检查，即使光标在屏幕外也尝试计算位置
      if (screenRow > term.rows) {
	console.log('光标不在屏幕内',screenRow,term.rows);
        return null; // 光标不在屏幕内
      }
      // 对于负的 screenRow，将其限制为 0，确保能够计算出有效的位置
      const adjustedScreenRow = Math.max(0, screenRow);
      
      try {
        const dims = term._core._renderService.dimensions.css;
        if (!dims || !dims.cell) return null;
        const cellWidth = dims.cell.width;
        const cellHeight = dims.cell.height;
        const x = screenCol * cellWidth;
        const y = adjustedScreenRow * cellHeight;
        const rect = terminalElement.getBoundingClientRect();
        
        // 计算最终位置，确保不会超出屏幕边界
        let pageX = rect.left + x;
        let pageY = rect.top + y + 20; // 添加20px的偏移量，确保菜单不会覆盖光标
        
        // 获取屏幕尺寸
        const screenWidth = window.innerWidth;
        const screenHeight = window.innerHeight;
        
        // 为自动完成菜单预留空间
        const menuWidth = 300;
        const menuHeight = 250;
        
        // 调整X坐标，确保菜单不会超出屏幕右侧
        if (pageX + menuWidth > screenWidth) {
          pageX = screenWidth - menuWidth - 10;
        }
        // 确保X坐标不会小于0
        pageX = Math.max(10, pageX);
        
        // 调整Y坐标，确保菜单不会超出屏幕底部
        if (pageY + menuHeight > screenHeight) {
          // 如果下方空间不足，尝试显示在光标上方
          if (pageY - menuHeight > 0) {
            pageY = pageY - menuHeight;
          } else {
            // 如果上方空间也不足，显示在屏幕底部
            pageY = screenHeight - menuHeight - 10;
          }
        }
        // 确保Y坐标不会小于0
        pageY = Math.max(10, pageY);
        
        return {
          screenRow,
          screenCol,
          x,
          y,
          pageX,
          pageY,
        };
      } catch (error) {
        console.error('计算光标位置时出错:', error);
        return null;
      }
    },
    onTouchEnd (e) {
      this.enSelect = false
      this.enScroll = false
      clearTimeout(this.longTouchTimeout)
      if (this.startSelect) {
        if (this.endSelect) {
          this.startSelect = null
          this.endSelect = null
          const selectionText = this.term.getSelection()
          writeText(selectionText).then(() => {
            this.notify.success('已复制到剪切板')
          }).catch(err => {
            this.notify.error('复制到剪切板失败：' + err)
          })
        } else {
          this.endSelect = this.startSelect
        }
      } else {
        // 仅在未触发长按时才触发这个事件
        //this.toggleVirtualKeyboard();
      }
    },
    onTouchMove (event) {
      if (this.enSelect) {
        // 滑动 选择 功能
        const clientX = this.fun_clientXY(event, 'clientX')
        const clientY = this.fun_clientXY(event, 'clientY')
        // 1. 先计算新的位置
        let newPos = this.calcPositionToColRow(clientX, clientY)
        if (this.endSelect) {
          // 2. 再计算字符差
          let dist = this.calcCharDistance(this.startSelect, newPos)
          if (dist > 0) {
            // 正向选择
            this.term.select(this.startSelect.col, this.startSelect.row, dist)
          } else {
            // 反向选择
            this.term.select(newPos.col, newPos.row, Math.abs(dist) + 1)
          }
        } else {
          // 2. 仅移动光标
          this.startSelect = newPos
          this.term.select(newPos.col, newPos.row, 1)
        }
      } else if (this.enScroll){
        // 滑动 scroll 功能
        const currentY = this.fun_clientXY(event, 'clientY')
        const deltaY = this.lastY - currentY
        if (Math.abs(deltaY) > SCROLL_THRESHOLD) {
          const lines = Math.floor(deltaY / SCROLL_SPEED)
          if (lines !== 0) {
            // 禁止再触发选择
            clearTimeout(this.longTouchTimeout)
            // 开始移动
            this.term.scrollLines(lines)
            this.lastY = currentY
            event.preventDefault() // 阻止页面滚动
          }
        }
      }
    },
    /**
     * 处理右键菜单事件
     */
    onContextMenu(event) {
      event.preventDefault();
      // 执行粘贴操作
      navigator.clipboard.readText().then(text => {
        if (text) {
          this.writeCode(text);
        }
      }).catch(err => {
        console.error('粘贴失败:', err);
      });
    },
    

    
    /**
     * 切换浮动菜单
     */
    toggleMenu() {
      this.menuOpen = !this.menuOpen;
	  this.isMenuItemActive = '';
    },

    /**
     * 切换端口转发面板
     */
    togglePortForward() {
      this.showPortForwardPanel = !this.showPortForwardPanel;
      // 保持菜单打开状态
    },

    /**
     * 切换常用命令面板
     */
    toggleCommonCommands() {
      this.showCommonCommandsPanel = !this.showCommonCommandsPanel;
      // 保持菜单打开状态
    },

    /**
     * 命令执行成功回调
     */
    onCommandExecuted() {
      // 将isMenuItemActive设置为空字符串
      this.isMenuItemActive = '';
	  this.showCommonCommandsPanel =false;
    },

    /**
     * 选择常用命令并执行
     */
    selectCommand(command) {
      // 先清除当前输入的内容
      if (this.currenLine.length > 0) {
        // 发送退格键清除当前输入
        for (let i = 0; i < this.currenLine.length; i++) {
          this.writeCode('\x7f'); // 退格键
        }
      }
      
      // 写入新命令并执行
      this.writeCode(command + '\n');
      this.term.scrollToBottom();
      this.term.focus();
      this.showAutocomplete.show = false;
      this.currenLine = '';
    },

    /**
     * 切换虚拟键盘
     */
    toggleVirtualKeyboard() {
      this.showKeyboard = !this.showKeyboard;
      // 动态控制系统软键盘
      this.toggleSystemKeyboard();
      // 更新终端大小
      this.updateTerminalSize();
      // 保持菜单打开状态
    },
    
    /**
     * 切换系统软键盘状态
     * @param 是否启用系统软键盘
     */
    toggleSystemKeyboard() {
      if (this.term && this.term.textarea && this.isMobile) {
        this.term.options.disableStdin = this.showKeyboard;
        //this.term.textarea.readOnly = this.showKeyboard;
      }
    },

    /**
     * 开始拖拽
     */
    startDrag(event) {
      // 只有点击菜单头部才允许拖拽
      if (event.target.closest('.menu-header')) {
        this.isDragging = true;
        this.dragStart.x = event.clientX;
        this.dragStart.y = event.clientY;
        // 记录初始位置
        this.initialPosition = { ...this.menuPosition };
        
        // 添加全局鼠标移动和释放事件
        document.addEventListener('mousemove', this.onDrag);
        document.addEventListener('mouseup', this.stopDrag);
        
        event.preventDefault();
      }
    },

    /**
     * 拖拽中
     */
    onDrag(event) {
      if (this.isDragging) {
        const deltaX = event.clientX - this.dragStart.x;
        const deltaY = event.clientY - this.dragStart.y;
        
        // 限制在可视区域内
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const menuWidth = 200; // 最大宽度
        const menuHeight = 300; // 估计高度
        
        const newRight = this.initialPosition.right - deltaX;
        const newTop = this.initialPosition.top + deltaY;
        
        this.menuPosition.right = Math.max(10, Math.min(newRight, viewportWidth - menuWidth - 10));
        this.menuPosition.top = Math.max(10, Math.min(newTop, viewportHeight - menuHeight - 10));
        
        event.preventDefault();
      }
    },

    /**
     * 停止拖拽
     */
    stopDrag() {
      if (this.isDragging) {
        this.isDragging = false;
        // 移除全局鼠标移动和释放事件
        document.removeEventListener('mousemove', this.onDrag);
        document.removeEventListener('mouseup', this.stopDrag);
      }
    },


    /**
     * 处理菜单操作
     */
    handleMenuAction(item) {
	  var action=item.action;
	  this.isMenuItemActive = item.id;
      // 先执行菜单项的操作
      if (this[action]) {
        this[action]();
      }
    },


    /**
     * 更新终端主题
     */
    updateTerminalTheme() {
      if (!this.term) return;
      const configStore = appConfigStore();
      const terminalTheme = XtermTheme.getTheme(configStore.terminalTheme) || XtermTheme.getTheme('OneDark');
      this.term.setOption('theme', terminalTheme);
    },
  }
}
</script>

<style scoped lang="scss">
.terminal-container {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 70px);
}

.show-autocomplete {
  position: fixed;
  display: flex;
  flex-direction: column;
  padding: 2px 0;
  background: rgba(30, 30, 30, 0.9);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  max-height: 250px;
  overflow-y: auto;
  z-index: 1000;
  transition: all 0.3s ease;
  
  .autocomplete-item {
    padding: 8px 10px;
    border-bottom: 1px solid var(--border-color);
    cursor: pointer;
    transition: background-color 0.2s;
    
    &:hover {
      background-color: var(--hover-color);
    }
    
    .command-name {
      font-weight: 500;
      margin-bottom: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    
    .command-content {
      font-size: 12px;
      color: var(--text-color-sub, #999);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-family: 'Courier New', monospace;
    }
  }
  
  .no-commands {
    padding: 10px;
    text-align: center;
    color: var(--text-color);
    font-size: 12px;
  }
}

/* 响应式设计 */
@media (max-width: 768px) {
  .show-autocomplete {
    max-height: 150px;
    font-size: 12px;
    
    .autocomplete-item {
      padding: 6px 8px;
      
      .command-name {
        font-size: 12px;
        margin-bottom: 1px;
      }
      
      .command-content {
        font-size: 10px;
      }
    }
  }
}

.my-terminal {
  flex: 1;
  background: var(--bg-color-body, #000000);
  :deep(.xterm-decoration-overview-ruler) {
    display: none !important;
  }
}

/* 浮动菜单栏 */
.floating-menu {
  position: fixed;
  z-index: 100;
  overflow: hidden;
  min-width: 30px;
  transition: all 0.3s ease;
  cursor: move;

  /* 右侧菜单样式 */
  &.right-menu {
    right: 20px;
    left: auto;

    .menu-content {
      flex-direction: row-reverse;

      .menu-items {
        border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
        border-radius: 0 4px 4px 0;
      }

      .menu-tab-content {
        border-radius: 4px 0 0 4px;
      }

      .menu-item {
        &:hover::after {
          left: auto;
          right: 100%;
          margin-left: 0;
          margin-right: 10px;
        }
      }
    }
  }

  .menu-header {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 5px;border-radius:5px;
    border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
    background: var(--bg-color-body, rgba(0, 0, 0, 0.9));
    

    .menu-toggle {
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text-color, white);
      cursor: pointer;
      border-radius: 4px;
      transition: background-color 0.3s;
      padding: 5px;

      .menu-icon {
        font-size: 18px;
        transition: none; /* 图标保持不变 */
      }

      &:hover {
        background: var(--hover-color, rgba(255, 255, 255, 0.1));
      }
    }

    .menu-title {
      margin-left: 10px;
      color: var(--text-color, white);
      font-size: 14px;
      font-weight: bold;
    }
  }

  .menu-content {
    display: flex;
    align-items: flex-start;
    background: var(--bg-color-body, rgba(0, 0, 0, 0.9));

    /* 左侧菜单图标 */
    .menu-items {
      width: 30px;
      border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
      border-right: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      border-radius: 4px 0 0 4px;

      .menu-item {
        display: flex;
        align-items: center;
        justify-content: center;
        padding:5px 0;
        color: var(--text-color, white);
        cursor: pointer;
        font-size: 14px;
        transition: all 0.3s;
        position: relative;
        width: 100%;
		border-top: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));

        .item-icon {
          font-size: 14px;
          text-align: center;
        }

        &:hover {
          background: var(--hover-color, rgba(255, 255, 255, 0.1));
        }

        &.active {
          background: var(--hover-color, rgba(255, 255, 255, 0.2));
          border-left: 3px solid var(--primary-color, #007bff);
        }

        &.close-item {
          margin-top: auto;
          &:hover {
            background: rgba(255, 0, 0, 0.2);
          }
        }

        /* 鼠标悬停显示名称 */
        &:hover::after {
          content: attr(data-title);
          position: absolute;
          left: 100%;
          top: 50%;
          transform: translateY(-50%);
          background: var(--bg-color-body, rgba(0, 0, 0, 0.9));
          color: var(--text-color, white);
          padding: 5px 10px;
          border-radius: 4px;
          font-size: 12px;
          white-space: nowrap;
          z-index: 101;
          margin-left: 10px;
          border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
        }
      }
    }

    /* 右侧选项卡内容 */
    .menu-tab-content {
      flex: 1;
      min-width: 300px;
      max-width: 400px;
      max-height: 400px;
      overflow-y: auto;
      border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
      border-radius: 0 4px 4px 0;
    }
  }

  /* 关闭状态 - 仅显示图标 */
  &:not(.menu-open) {
    min-width: 30px;
    width: 30px;
  }
}

/* 打开状态 */
.floating-menu.menu-open {
  min-width: 10px;
}


/* 虚拟键盘 */
.footer-keyboard {
  height: 330px;
  background: var(--bg-color-body, #222);
  flex-shrink: 0;
  transition: max-height 0.3s ease;
  overflow: hidden;
  border-top: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
}

/* 快捷键盘 */
.footer-shortcut-keyboard {
  height: 100px;
  background: var(--bg-color-body, #222);
  flex-shrink: 0;
  transition: max-height 0.3s ease;
  overflow: hidden;
  border-top: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
}

.footer-keyboard.hide {
  max-height: 0;
  height: 0;
  padding: 0;
}
.menu-items .menu-header{padding:0;border:none;}
</style>
