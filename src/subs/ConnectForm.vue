<template>
  <el-form ref="form" :model="config" :rules="configRules" label-width="5rem" class="conn-form" size="large" label-suffix=":">
    <el-form-item :label="$t('connect.name')" prop="name">
      <el-input v-model="config.name" :placeholder="$t('connect.name_placeholder')" />
    </el-form-item>
    <el-form-item :label="$t('connect.group')">
      <el-autocomplete
          v-model="config.group"
          :placeholder="$t('connect.group_placeholder')"
          :fetch-suggestions="querySearch"
          clearable
          style="width: 100%"
      />
    </el-form-item>
    <el-form-item :label="$t('connect.host')" prop="host">
      <el-input v-model="config.host" :placeholder="$t('connect.host_placeholder')" />
    </el-form-item>
    <el-form-item :label="$t('connect.port')" prop="port">
      <el-input-number v-model="config.port" :min="1" :max="65535" :placeholder="$t('connect.port_placeholder')" style="min-width: 15rem;"/>
    </el-form-item>
    <el-form-item :label="$t('connect.username')" prop="username">
      <el-input v-model="config.username" :placeholder="$t('connect.username_placeholder')" />
    </el-form-item>

    <!-- 认证方式 -->
    <el-form-item :label="$t('connect.authType')">
      <el-radio-group v-model="config.authType" @change="handleAuthTypeChange">
        <el-radio value="password">{{ $t('connect.authType_pw') }}</el-radio>
        <el-radio value="key">{{ $t('connect.authType_key') }}</el-radio>
      </el-radio-group>
    </el-form-item>

    <!-- 密码认证 -->
    <template v-if="config.authType === 'password'">
      <el-form-item v-if="config.configId" :label="$t('connect.password')" prop="password">
        <el-input v-model="config.passwordNew" type="password" :placeholder="$t('connect.passwordNew_placeholder')" show-password />
      </el-form-item>
      <el-form-item v-else :label="$t('connect.password')" prop="password">
        <el-input v-model="config.password" type="password" :placeholder="$t('connect.password_placeholder')" show-password />
      </el-form-item>
    </template>

    <!-- 私钥认证 -->
    <template v-if="config.authType === 'key'">
      <el-form-item :label="$t('connect.privateKeyPath')">
        <el-input v-model="config.privateKeyPath" :placeholder="$t('connect.privateKeyPath_placeholder')" />
      </el-form-item>
      <el-form-item :label="$t('connect.privateKeyData')">
        <el-input
            v-model="config.privateKeyData"
            type="textarea"
            :rows="3"
            :placeholder="$t('connect.privateKeyData_placeholder')"
        />
      </el-form-item>
      <el-form-item :label="$t('connect.keyPassword')">
        <el-input
            v-model="config.keyPassword"
            type="password"
            :placeholder="$t('connect.keyPassword_placeholder')"
            show-password
        />
      </el-form-item>
    </template>

    <el-form-item :label="$t('connect.bastionConfigId')">
      <el-select v-model="config.bastionConfigId"
                 :value-on-clear="''"
                 :placeholder="$t('connect.bastionConfigId_placeholder')"
                 clearable
                 style="width: 100%">
        <el-option
            v-for="sess in filterBastionSessions"
            :key="sess.configId"
            :value="sess.configId"
            :label="sess.name + '(' + sess.username + '@' + sess.host + ')'"
        />
      </el-select>
    </el-form-item>

    <!-- 高级选项 -->
    <el-form-item :label="$t('connect.timeout')">
      <el-input-number v-model="config.timeout" :min="1" :max="300" />
    </el-form-item>
    <el-form-item :label="$t('connect.keepaliveInterval')">
      <el-input-number v-model="config.keepaliveInterval" :min="0" :max="300" />
    </el-form-item>
  </el-form>
</template>

<script>
import {useMngStore} from "@/store.js";

export const DEFAULT_CONFIG = {
  name: '',
  group: '',
  host: '',
  port: 22,
  username: 'root',
  authType: 'password',
  password: '',
  passwordNew: '',
  privateKeyPath: '',
  privateKeyData: '',
  keyPassword: '',
  timeout: 30,
  keepaliveInterval: 30,
  bastionConfigId: '',
};

export default {
  name: "ConnForm",
  data() {
    return {
      bastionSessions: [],

      configRules: {
        name: [
          { required: true, message: this.$t('connect.name_message'), trigger: 'blur' },
        ],
        host: [ { required: true, message: this.$t('connect.host_message'),trigger: 'blur' } ],
        port: [ { required: true, message: this.$t('connect.port_message'),trigger: 'blur' } ],
        username: [ { required: true, message: this.$t('connect.username_message'),trigger: 'blur' } ],
        password: [ { required: false, message: this.$t('connect.password_message'),trigger: 'blur' } ],
      }
    }
  },
  computed: {
    filterBastionSessions() {
      if (this.config?.configId) {
        return this.bastionSessions.filter(x => x.configId !== this.config.configId)
      } else {
        return this.bastionSessions
      }
    },
    groups() {
      const configs = useMngStore().configList;
      const groups = new Set();
      configs.forEach(config => {
        if (config.group) {
          groups.add(config.group);
        }
      });
      return Array.from(groups).sort();
    },
    config: {
      get() {
        return this.$attrs.modelValue;
      },
      set(val) {
        this.$emit('update:modelValue', val);
      }
    }
  },
  mounted() {
    this.bastionSessions = useMngStore().configList
  },
  methods: {
    valid(func) {
      this.$refs.form.validate(valid => {
        if (valid) {
          func()
        }
      })
    },
    handleAuthTypeChange(val) {
      this.config.authType = val;
      if (val === 'password') {
        this.config.privateKeyPath = '';
        this.config.privateKeyData = '';
        this.config.keyPassword = '';
      } else {
        this.config.password = '';
      }
    },
    reset() {
      this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
      this.config.authType = 'password';
    },
    querySearch(queryString, callback) {
      const groups = this.groups;
      const results = queryString ? groups.filter(group => {
        return group.toLowerCase().includes(queryString.toLowerCase());
      }) : groups;
      callback(results.map(group => ({
        value: group,
        label: group
      })));
    }
  }
};
</script>

<style scoped lang="scss">
.conn-form {
  display: inline-block;
  background-color: var(--bg-color-body, #ffffff) !important;
  color: var(--text-color-body, #333333) !important;
  padding: 20px;
  border-radius: 8px;
  :deep(.el-collapse-item__header) {
    padding-left: 10px;
    font-size: 14px;
  }
  :deep(.el-form-item) {
    margin-bottom: 18px;
  }
  :deep(.el-form-item__error) {
    font-size: 10px;
  }
  :deep(.el-form-item__label) {
    color: var(--text-color-body, #333333) !important;
    font-weight: 500;
  }
  :deep(.el-input__inner),
  :deep(.el-radio__label) {
    color: var(--text-color-body, #333333) !important;
  }
  :deep(.el-input-number__decrease) ,:deep(.el-input-number__increase),:deep(.el-select__wrapper){
	background-color: var(--bg-color-body, #ffffff) !important;
    color: var(--text-color-body, #333333) !important;
    border-color: var(--border-color, #333333) !important;
  }
}
</style>
