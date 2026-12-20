<template>
  <div class="home">
    <div class="home-editor" :inert="libraryVisible || undefined">
      <TheEditor />
    </div>
    <LibraryHome v-if="libraryAvailable" v-show="libraryVisible" />
  </div>
</template>

<!-- eslint-disable vue/multi-word-component-names -->
<script setup lang="ts">
// @ is an alias to /src
import LibraryHome from '@/components/library/LibraryHome.vue';
import TheEditor from '@/components/TheEditor.vue';
import { libraryAvailable, useLibraryHome } from '@/composables/useLibraryHome';

defineOptions({
  name: 'Home',
});

const { visible: libraryVisible } = useLibraryHome();
</script>

<style scoped>
.home {
  display: flex;
  flex-direction: column;

  flex: 1;
  height: 100%;
}

.home-editor {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
</style>
