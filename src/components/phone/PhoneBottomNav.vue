<script setup lang="ts">
import {
  PhMagicWand,
  PhMusicNotes,
  PhPencilSimple,
  PhSlidersHorizontal,
  PhTextAa,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { computed } from 'vue';

import type { PhoneTab } from './phoneTab';

const tab = defineModel<PhoneTab>({ required: true });
const { t } = useTranslation();

const tabs = computed(() => [
  {
    id: 'score' as const,
    icon: PhMusicNotes,
    label: t(($) => $.toolbar.phone.score, { ns: 'toolbar' }),
  },
  {
    id: 'neumes' as const,
    icon: PhPencilSimple,
    label: t(($) => $.toolbar.phone.neumes, { ns: 'toolbar' }),
  },
  {
    id: 'lyrics' as const,
    icon: PhTextAa,
    label: t(($) => $.toolbar.phone.lyrics, { ns: 'toolbar' }),
  },
  {
    id: 'style' as const,
    icon: PhMagicWand,
    label: t(($) => $.toolbar.phone.style, { ns: 'toolbar' }),
  },
  {
    id: 'settings' as const,
    icon: PhSlidersHorizontal,
    label: t(($) => $.toolbar.phone.settings, { ns: 'toolbar' }),
  },
]);

function select(id: PhoneTab) {
  // Tapping the open tab again closes its sheet and goes back to the score.
  tab.value = tab.value === id && id !== 'score' ? 'score' : id;
}
</script>

<template>
  <nav class="phone-nav no-print" data-editor-shortcuts="ignore">
    <button
      v-for="item in tabs"
      :key="item.id"
      type="button"
      :aria-current="tab === item.id ? 'page' : undefined"
      @click="select(item.id)"
    >
      <component
        :is="item.icon"
        class="size-6"
        :weight="tab === item.id ? 'fill' : 'regular'"
      />
      <span>{{ item.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.phone-nav {
  display: flex;
  flex: none;
  padding-bottom: env(safe-area-inset-bottom);
  background: var(--chrome-surface);
  border-top: 1px solid var(--chrome-separator);
}
.phone-nav button {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 56px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 0.6875rem;
  color: var(--muted-foreground);
}
.phone-nav button span {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.phone-nav button[aria-current='page'] {
  color: var(--primary);
  font-weight: 600;
}
/* Landscape phones: a narrow rail on the left keeps the height for the score. */
@media (max-height: 520px) {
  .phone-nav {
    flex-direction: column;
    width: 76px;
    padding-bottom: 0;
    border-top: 0;
    border-inline-end: 1px solid var(--chrome-separator);
  }
  .phone-nav button {
    flex: 1;
    min-height: 0;
    gap: 1px;
    line-height: 1.15;
  }
  .phone-nav button :deep(svg) {
    width: 20px;
    height: 20px;
  }
}
</style>
