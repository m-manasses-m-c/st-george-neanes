<script setup lang="ts">
import {
  PhArrowClockwise,
  PhArrowCounterClockwise,
  PhPause,
  PhPlay,
  PhStop,
} from '@phosphor-icons/vue';

import { EventBus } from '@/eventBus';
import { IpcMainChannels } from '@/ipc/ipcChannels';
import { AudioState } from '@/services/audio/AudioService';

defineProps<{ canUndo: boolean; canRedo: boolean; audioState: AudioState }>();
const emit = defineEmits<{
  (event: 'play'): void;
  (event: 'stop'): void;
}>();
</script>

<template>
  <div class="phone-edit-bar no-print" data-editor-shortcuts="ignore">
    <button
      type="button"
      :disabled="!canUndo"
      :aria-label="$t(($) => $.menu.edit.undo, { ns: 'menu' })"
      @click="EventBus.$emit(IpcMainChannels.FileMenuUndo)"
    >
      <PhArrowCounterClockwise class="size-6" />
    </button>
    <button
      type="button"
      :disabled="!canRedo"
      :aria-label="$t(($) => $.menu.edit.redo, { ns: 'menu' })"
      @click="EventBus.$emit(IpcMainChannels.FileMenuRedo)"
    >
      <PhArrowClockwise class="size-6" />
    </button>
    <button
      type="button"
      class="ms-auto"
      :disabled="audioState === AudioState.Stopped"
      :aria-label="$t(($) => $.dialog.playbackSettings.stop, { ns: 'dialog' })"
      @click="emit('stop')"
    >
      <PhStop weight="fill" class="size-6" />
    </button>
    <button
      type="button"
      class="play"
      :aria-label="
        audioState === AudioState.Playing
          ? $t(($) => $.dialog.playbackSettings.pause, { ns: 'dialog' })
          : $t(($) => $.dialog.playbackSettings.play, { ns: 'dialog' })
      "
      @click="emit('play')"
    >
      <PhPause
        v-if="audioState === AudioState.Playing"
        weight="fill"
        class="size-5"
      />
      <PhPlay v-else weight="fill" class="size-5" />
    </button>
  </div>
</template>

<style scoped>
.phone-edit-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  background: var(--chrome-surface);
  border-top: 1px solid var(--chrome-separator);
}
button {
  display: inline-flex;
  width: 48px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
}
button:disabled {
  opacity: 0.35;
}
button:active {
  background: var(--muted);
}
.play {
  height: 40px;
  color: var(--primary-foreground);
  background: var(--primary);
}
.play:active {
  background: var(--primary);
  filter: brightness(0.92);
}
</style>
