<script setup lang="ts">
import {
  PhArticle,
  PhFile,
  PhImage,
  PhKey,
  PhNotePencil,
  PhParagraph,
  PhTextAUnderline,
  PhTextT,
  PhTrash,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { computed } from 'vue';

defineProps<{ canInsertPageBreak: boolean; hasSelection: boolean }>();

const emit = defineEmits<{
  (event: 'mode-key'): void;
  (event: 'martyria'): void;
  (event: 'text-box'): void;
  (event: 'rich-text-box'): void;
  (event: 'drop-cap'): void;
  (event: 'annotation'): void;
  (event: 'image'): void;
  (event: 'line-break'): void;
  (event: 'page-break'): void;
  (event: 'delete'): void;
}>();

const { t } = useTranslation();

const items = computed(() => [
  {
    event: 'mode-key' as const,
    icon: PhKey,
    label: t(($) => $.toolbar.phone.modeKey, { ns: 'toolbar' }),
  },
  {
    event: 'martyria' as const,
    icon: PhNotePencil,
    label: t(($) => $.toolbar.phone.martyria, { ns: 'toolbar' }),
  },
  {
    event: 'text-box' as const,
    icon: PhTextT,
    label: t(($) => $.toolbar.phone.textBox, { ns: 'toolbar' }),
  },
  {
    event: 'rich-text-box' as const,
    icon: PhArticle,
    label: t(($) => $.toolbar.phone.richText, { ns: 'toolbar' }),
  },
  {
    event: 'drop-cap' as const,
    icon: PhTextAUnderline,
    label: t(($) => $.toolbar.phone.dropCap, { ns: 'toolbar' }),
  },
  {
    event: 'annotation' as const,
    icon: PhNotePencil,
    label: t(($) => $.menu.insert.annotation, { ns: 'menu' }),
  },
  {
    event: 'image' as const,
    icon: PhImage,
    label: t(($) => $.toolbar.phone.image, { ns: 'toolbar' }),
  },
  {
    event: 'line-break' as const,
    icon: PhParagraph,
    label: t(($) => $.toolbar.phone.lineBreak, { ns: 'toolbar' }),
  },
  {
    event: 'page-break' as const,
    icon: PhFile,
    label: t(($) => $.toolbar.phone.pageBreak, { ns: 'toolbar' }),
  },
]);

function trigger(event: (typeof items.value)[number]['event']) {
  // Each insert event takes no payload; the switch keeps emit typed.
  switch (event) {
    case 'mode-key':
      return emit('mode-key');
    case 'martyria':
      return emit('martyria');
    case 'text-box':
      return emit('text-box');
    case 'rich-text-box':
      return emit('rich-text-box');
    case 'drop-cap':
      return emit('drop-cap');
    case 'annotation':
      return emit('annotation');
    case 'image':
      return emit('image');
    case 'line-break':
      return emit('line-break');
    case 'page-break':
      return emit('page-break');
  }
}
</script>

<template>
  <div class="insert-grid">
    <button
      v-for="item in items"
      :key="item.event"
      type="button"
      :disabled="
        (item.event === 'page-break' && !canInsertPageBreak) ||
        ((item.event === 'line-break' || item.event === 'annotation') &&
          !hasSelection)
      "
      @click="trigger(item.event)"
    >
      <component :is="item.icon" class="size-6" />
      <span>{{ item.label }}</span>
    </button>
    <button
      type="button"
      class="danger"
      :disabled="!hasSelection"
      @click="emit('delete')"
    >
      <PhTrash class="size-6" />
      <span>{{ t(($) => $.toolbar.phone.delete, { ns: 'toolbar' }) }}</span>
    </button>
  </div>
</template>

<style scoped>
.insert-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 8px;
  padding: 12px;
}
.insert-grid button {
  display: flex;
  min-height: 72px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 4px;
  border: 1px solid var(--border);
  border-radius: 12px;
  font-size: 0.75rem;
  line-height: 1.2;
  overflow-wrap: anywhere;
  hyphens: auto;
  text-align: center;
  background: var(--background);
}
.insert-grid button:active {
  background: var(--muted);
}
.insert-grid button:disabled {
  opacity: 0.4;
}
.insert-grid .danger {
  color: var(--destructive);
}
</style>
