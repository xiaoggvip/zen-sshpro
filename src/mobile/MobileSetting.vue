<template>
  <div class="content" style="text-align: center;">
    <setting-form />
    
    <div class="update-section">
      <update-checker :dialog-width="'80%'"/>
    </div>

    <footer class="mobile-footer">Copyright © 2026, by <a @click="showAbout">xiaogg</a></footer>
  </div>
</template>

<script>
import SettingForm from "@/subs/SettingForm.vue";
import {openUrl} from "@tauri-apps/plugin-opener";
import UpdateChecker from "@/components/UpdateChecker.vue";

export default {
  name: "MobileSetting",
  components: {SettingForm, UpdateChecker},
  methods: {
    showAbout(){
      openUrl("https://gitee.com/web/zen-sshpro").then()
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
  .mobile-footer {
    font-size: 0.9rem;
    margin-top: 20px;
  }
}
</style>
