<script setup lang="ts">
import type { PlaybackMode } from '@/services/audio/PlaybackService';
const mode = defineModel<PlaybackMode>({ required: true });
</script>

<template>
  <select
    v-model="mode"
    class="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground"
    :aria-label="$t(($) => $.dialog.playbackSettings.tracks, { ns: 'dialog' })"
    @keydown.stop
  >
    <option value="both">
      {{ $t(($) => $.dialog.playbackSettings.both, { ns: 'dialog' }) }}
    </option>
    <option value="melody">
      {{ $t(($) => $.dialog.playbackSettings.melodyOnly, { ns: 'dialog' }) }}
    </option>
    <option value="ison">
      {{ $t(($) => $.dialog.playbackSettings.isonOnly, { ns: 'dialog' }) }}
    </option>
  </select>
</template>
