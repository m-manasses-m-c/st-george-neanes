<script setup lang="ts">
import {
  PhClipboardText,
  PhCopy,
  PhPlay,
  PhScissors,
  PhTrash,
  PhX,
} from '@phosphor-icons/vue';

defineProps<{
  // Sing only plays the selection; Edit can also change it.
  editing: boolean;
  canCopy: boolean;
  canPaste: boolean;
  canPlay: boolean;
}>();

const emit = defineEmits<{
  (event: 'cut'): void;
  (event: 'copy'): void;
  (event: 'paste'): void;
  (event: 'delete'): void;
  (event: 'play'): void;
  (event: 'close'): void;
}>();
</script>

<template>
  <div class="phone-selection no-print" data-editor-shortcuts="ignore">
    <div class="hint">
      <span>
        {{ $t(($) => $.dialog.playbackSettings.tapLastNote, { ns: 'dialog' }) }}
      </span>
      <button
        type="button"
        class="close"
        :aria-label="$t(($) => $.toolbar.phone.close, { ns: 'toolbar' })"
        @click="emit('close')"
      >
        <PhX class="size-5" />
      </button>
    </div>
    <div class="actions">
      <button
        v-if="editing"
        type="button"
        :disabled="!canCopy"
        @click="emit('cut')"
      >
        <PhScissors class="size-6" />
        <span>{{ $t(($) => $.menu.edit.cut, { ns: 'menu' }) }}</span>
      </button>
      <button
        v-if="editing"
        type="button"
        :disabled="!canCopy"
        @click="emit('copy')"
      >
        <PhCopy class="size-6" />
        <span>{{ $t(($) => $.menu.edit.copy, { ns: 'menu' }) }}</span>
      </button>
      <button
        v-if="editing"
        type="button"
        :disabled="!canPaste"
        @click="emit('paste')"
      >
        <PhClipboardText class="size-6" />
        <span>{{ $t(($) => $.menu.edit.paste, { ns: 'menu' }) }}</span>
      </button>
      <button
        v-if="editing"
        type="button"
        :disabled="!canCopy"
        @click="emit('delete')"
      >
        <PhTrash class="size-6" />
        <span>{{ $t(($) => $.toolbar.phone.delete, { ns: 'toolbar' }) }}</span>
      </button>
      <button type="button" :disabled="!canPlay" @click="emit('play')">
        <PhPlay weight="fill" class="size-6" />
        <span>
          {{ $t(($) => $.dialog.playbackSettings.play, { ns: 'dialog' }) }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.phone-selection {
  flex: none;
  padding: 4px 8px 6px;
  background: var(--chrome-surface);
  border-top: 1px solid var(--chrome-separator);
}
.hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 8px;
  font-size: 14px;
}
.close {
  display: grid;
  place-items: center;
  width: 44px;
  height: 36px;
}
.actions {
  display: flex;
}
.actions button {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 0;
  min-height: 48px;
  justify-content: center;
  font-size: 12px;
}
.actions button:disabled {
  opacity: 0.4;
}
.actions span {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-height: 520px) {
  .phone-selection {
    display: flex;
    flex-direction: row-reverse;
    align-items: center;
  }
  .hint {
    flex: none;
    gap: 8px;
  }
  .actions {
    flex: 1;
  }
}
</style>
