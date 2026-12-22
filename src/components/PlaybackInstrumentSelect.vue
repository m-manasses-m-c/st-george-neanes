<script setup lang="ts">
import {
  PLAYBACK_INSTRUMENTS,
  type PlaybackInstrument,
} from '@/services/audio/Instruments';

const instrument = defineModel<PlaybackInstrument>({ required: true });
</script>

<template>
  <select
    v-model="instrument"
    class="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground"
    :aria-label="
      $t(($) => $.dialog.playbackSettings.instrument, { ns: 'dialog' })
    "
    @keydown.stop
  >
    <option v-for="id in PLAYBACK_INSTRUMENTS" :key="id" :value="id">
      {{
        $t(($) => $.dialog.playbackSettings.instruments[id], { ns: 'dialog' })
      }}
    </option>
  </select>
</template>
