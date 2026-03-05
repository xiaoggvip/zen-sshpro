<template>
  <div class="port-forward-component">
    <div class="panel-header">
      <span>{{ $t('portForward.title') || '端口转发' }}</span>
      <el-button size="small" type="primary" @click="showPortForwardDialog">
        {{ $t('portForward.add') || '添加' }}
      </el-button>
    </div>
    <div v-if="portForwards.length > 0" class="forward-list">
      <div v-for="pf in portForwards" :key="pf.id" class="forward-item">
        <span>{{ pf.local_host }}:{{ pf.local_port }} -> {{ pf.remote_host }}:{{ pf.remote_port }}</span>
        <el-button size="small" type="danger" @click="closePortForward(pf)">
          {{ $t('portForward.close') || '关闭' }}
        </el-button>
      </div>
    </div>
    <div v-else class="forward-empty">
      <span>{{ $t('portForward.empty') || '暂无端口转发' }}</span>
    </div>

    <!-- 端口转发对话框 -->
    <el-dialog v-model="showPortForward" :title="$t('portForward.addTitle') || '添加端口转发'" width="400px">
      <el-form :model="forwardConfig" label-width="80px">
        <el-form-item :label="$t('portForward.localPort') || '本地端口'">
          <el-input-number v-model="forwardConfig.local_port" :min="1024" :max="65535" style="width: 100%"/>
        </el-form-item>
        <el-form-item :label="$t('portForward.remoteHost') || '远程主机'">
          <el-input v-model="forwardConfig.remote_host" :placeholder="$t('portForward.remoteHostPlaceholder') || '远程目标地址'" />
        </el-form-item>
        <el-form-item :label="$t('portForward.remotePort') || '远程端口'">
          <el-input-number v-model="forwardConfig.remote_port" :min="1" :max="65535" style="width: 100%"/>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showPortForward = false">{{ $t('common.cancel') || '取消' }}</el-button>
        <el-button type="primary" @click="createPortForward">{{ $t('common.confirm') || '确定' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script>
import { invoke } from "@tauri-apps/api/core";

export default {
  name: "PortForward",
  props: {
    sessionId: {
      type: String,
      required: true
    }
  },
  data() {
    return {
      portForwards: [],
      showPortForward: false,
      forwardConfig: {
        local_host: '127.0.0.1',
        local_port: 0,
        remote_host: '',
        remote_port: 22,
      }
    }
  },
  mounted() {
    this.loadPortForwards();
  },
  methods: {
    /**
     * 加载端口转发列表
     */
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

    /**
     * 显示添加端口转发对话框
     */
    showPortForwardDialog() {
      this.forwardConfig.local_port = 0;
      this.forwardConfig.remote_host = '';
      this.forwardConfig.remote_port = 22;
      this.showPortForward = true;
    },

    /**
     * 创建端口转发
     */
    async createPortForward() {
      if (!this.forwardConfig.remote_host) {
        this.$message.warning(this.$t('portForward.remoteHostRequired') || '请输入远程主机地址');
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
        this.handleForwardSuccess(result);
        this.$message.success(this.$t('portForward.createSuccess') || '端口转发创建成功');
      } catch (e) {
        this.$message.error(this.$t('portForward.createFailed') || '创建端口转发失败: ' + e);
      }
    },

    /**
     * 关闭端口转发
     */
    async closePortForward(pf) {
      try {
        await invoke('ssh_close_port_forward', {
          sessionId: this.sessionId,
          channelId: pf.channel_id,
        });
        // 从本地列表中移除
        const idx = this.portForwards.findIndex(f => f.channel_id === pf.channel_id);
        if (idx >= 0) {
          this.portForwards.splice(idx, 1);
          this.$emit('forward-closed', pf);
        }
      } catch (e) {
        this.$message.error(this.$t('portForward.closeFailed') || '关闭端口转发失败: ' + e);
      }
    },

    /**
     * 处理端口转发成功
     */
    handleForwardSuccess(data) {
      console.log('PortForward handleForwardSuccess data:', data);
      const forward = {
        id: 'pf_' + Math.random().toString(36).substring(2),
        sessionId: this.sessionId,
        channel_id: data.channelId || data.channel_id,
        local_host: data.localHost || data.local_host || '127.0.0.1',
        local_port: data.localPort || data.local_port || 0,
        remote_host: data.remoteHost || data.remote_host || '',
        remote_port: data.remotePort || data.remote_port || 0,
        state: 'active'
      };
      this.portForwards.push(forward);
      this.$emit('forward-added', forward);
    },

    /**
     * 处理端口转发关闭
     */
    handleForwardClosed(data) {
      const channelId = data.channel_id || data.channelId;
      const idx = this.portForwards.findIndex(f => f.channel_id === channelId);
      if (idx >= 0) {
        const pf = this.portForwards[idx];
        this.portForwards.splice(idx, 1);
        this.$emit('forward-closed', pf);
      }
    }
  }
}
</script>

<style scoped lang="scss">
.port-forward-component {
  .panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 15px;
    border-bottom: 1px solid #eee;
    font-weight: bold;
    font-size: 14px;
  }

  .forward-list {
    padding: 10px;
  }

  .forward-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px;
    background: var(--bg-color-body, #f9f9f9);
    border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
    border-radius: 4px;
    margin-bottom: 8px;
    font-size: 13px;
  }

  .forward-empty {
    padding: 20px;
    text-align: center;
    color: #999;
    font-size: 14px;
  }
}
</style>