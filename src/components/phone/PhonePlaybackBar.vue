<script setup lang="ts">
import {
  PhCaretUp,
  PhCheck,
  PhPause,
  PhPlay,
  PhRepeat,
  PhSkipBack,
  PhSkipForward,
  PhSlidersHorizontal,
  PhStop,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { computed, ref } from 'vue';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Slider } from '@/components/ui/slider';
import { usePracticeTitle } from '@/composables/usePracticeTitle';
import { AudioState } from '@/services/audio/AudioService';
import {
  PLAYBACK_INSTRUMENTS,
  type PlaybackInstrument,
} from '@/services/audio/Instruments';
import type { PlaybackOptions } from '@/services/audio/PlaybackService';
import type { PracticeUnit } from '@/services/audio/Practice';

const props = defineProps<{
  audioState: AudioState;
  units: PracticeUnit[];
  currentUnit: PracticeUnit | undefined;
  mode: PlaybackOptions['mode'];
  instrument: PlaybackInstrument;
  speed: number;
}>();

const loop = defineModel<boolean>('loop', { required: true });

const emit = defineEmits<{
  (event: 'play'): void;
  (event: 'stop'): void;
  (event: 'pick-unit', unit: PracticeUnit): void;
  (event: 'update:mode', mode: PlaybackOptions['mode']): void;
  (event: 'update:instrument', instrument: PlaybackInstrument): void;
  (event: 'update:speed', speed: number): void;
  (event: 'open-settings'): void;
}>();

const { t } = useTranslation();
const practiceTitle = usePracticeTitle();
const unitsOpen = ref(false);
const optionsOpen = ref(false);

const playing = computed(() => props.audioState === AudioState.Playing);
const unitIndex = computed(() =>
  props.currentUnit ? props.units.indexOf(props.currentUnit) : -1,
);
const playLabel = computed(() =>
  playing.value
    ? t(($) => $.dialog.playbackSettings.pause, { ns: 'dialog' })
    : t(($) => $.dialog.playbackSettings.play, { ns: 'dialog' }),
);
const modes = computed(() => [
  {
    value: 'both' as const,
    label: t(($) => $.dialog.playbackSettings.both, { ns: 'dialog' }),
  },
  {
    value: 'melody' as const,
    label: t(($) => $.dialog.playbackSettings.melodyOnly, { ns: 'dialog' }),
  },
  {
    value: 'ison' as const,
    label: t(($) => $.dialog.playbackSettings.isonOnly, { ns: 'dialog' }),
  },
]);

function step(offset: number) {
  const index =
    unitIndex.value < 0
      ? offset > 0
        ? 0
        : props.units.length - 1
      : unitIndex.value + offset;
  const unit = props.units[index];
  if (unit) {
    emit('pick-unit', unit);
  }
}

function pick(unit: PracticeUnit) {
  unitsOpen.value = false;
  emit('pick-unit', unit);
}

function openAllSettings() {
  optionsOpen.value = false;
  emit('open-settings');
}
</script>

<template>
  <div class="phone-playback no-print" data-editor-shortcuts="ignore">
    <div v-if="units.length" class="unit-row">
      <button type="button" class="unit-chip" @click="unitsOpen = true">
        <span class="truncate">
          {{
            currentUnit
              ? practiceTitle(currentUnit.title)
              : $t(($) => $.dialog.playbackSettings.pickExercise, {
                  ns: 'dialog',
                })
          }}
        </span>
        <PhCaretUp class="size-4 flex-none" />
      </button>
      <button
        type="button"
        class="loop-toggle"
        :aria-pressed="loop"
        :aria-label="
          $t(($) => $.dialog.playbackSettings.practiceLoop, { ns: 'dialog' })
        "
        @click="loop = !loop"
      >
        <PhRepeat class="size-5" />
      </button>
    </div>
    <div class="controls">
      <button
        type="button"
        class="control"
        :disabled="audioState === AudioState.Stopped"
        :aria-label="
          $t(($) => $.dialog.playbackSettings.stop, { ns: 'dialog' })
        "
        @click="emit('stop')"
      >
        <PhStop weight="fill" class="size-6" />
      </button>
      <button
        type="button"
        class="control"
        :disabled="!units.length || unitIndex === 0"
        :aria-label="$t(($) => $.toolbar.phone.previousUnit, { ns: 'toolbar' })"
        @click="step(-1)"
      >
        <PhSkipBack weight="fill" class="size-6" />
      </button>
      <button
        type="button"
        class="play"
        :aria-label="playLabel"
        @click="emit('play')"
      >
        <PhPause v-if="playing" weight="fill" class="size-7" />
        <PhPlay v-else weight="fill" class="size-7" />
      </button>
      <button
        type="button"
        class="control"
        :disabled="!units.length || unitIndex === units.length - 1"
        :aria-label="$t(($) => $.toolbar.phone.nextUnit, { ns: 'toolbar' })"
        @click="step(1)"
      >
        <PhSkipForward weight="fill" class="size-6" />
      </button>
      <button
        type="button"
        class="control"
        :aria-label="
          $t(($) => $.toolbar.phone.playbackOptions, { ns: 'toolbar' })
        "
        @click="optionsOpen = true"
      >
        <PhSlidersHorizontal class="size-6" />
      </button>
    </div>

    <Sheet v-model:open="unitsOpen">
      <SheetContent side="bottom" class="phone-sheet-content">
        <SheetHeader>
          <SheetTitle class="text-base">
            {{ $t(($) => $.toolbar.phone.units, { ns: 'toolbar' }) }}
          </SheetTitle>
        </SheetHeader>
        <ul class="unit-list">
          <li v-for="unit in units" :key="unit.start">
            <button
              type="button"
              class="unit-item"
              :aria-current="unit === currentUnit"
              @click="pick(unit)"
            >
              <PhCheck
                class="size-5 flex-none"
                :class="unit === currentUnit ? '' : 'invisible'"
              />
              <span class="truncate">{{ practiceTitle(unit.title) }}</span>
            </button>
          </li>
        </ul>
      </SheetContent>
    </Sheet>

    <Sheet v-model:open="optionsOpen">
      <SheetContent side="bottom" class="phone-sheet-content">
        <SheetHeader>
          <SheetTitle class="text-base">
            {{ $t(($) => $.toolbar.phone.playbackOptions, { ns: 'toolbar' }) }}
          </SheetTitle>
        </SheetHeader>
        <div class="options">
          <div class="option-label">
            {{ $t(($) => $.dialog.playbackSettings.tracks, { ns: 'dialog' }) }}
          </div>
          <div class="segmented" role="radiogroup">
            <button
              v-for="option in modes"
              :key="option.value"
              type="button"
              role="radio"
              :aria-checked="mode === option.value"
              @click="emit('update:mode', option.value)"
            >
              {{ option.label }}
            </button>
          </div>
          <div class="option-label">
            {{
              $t(($) => $.dialog.playbackSettings.instrument, { ns: 'dialog' })
            }}
          </div>
          <div class="instruments" role="radiogroup">
            <button
              v-for="id in PLAYBACK_INSTRUMENTS"
              :key="id"
              type="button"
              role="radio"
              :aria-checked="instrument === id"
              @click="emit('update:instrument', id)"
            >
              {{
                $t(($) => $.dialog.playbackSettings.instruments[id], {
                  ns: 'dialog',
                })
              }}
            </button>
          </div>
          <div class="option-label">
            {{ $t(($) => $.toolbar.main.speed, { ns: 'toolbar' }) }}
            <span class="tabular-nums">{{ Math.round(speed * 100) }}%</span>
          </div>
          <Slider
            class="py-3"
            :min="0.1"
            :max="3"
            :step="0.05"
            :disabled="playing"
            :model-value="[speed]"
            @update:model-value="emit('update:speed', $event?.[0] ?? speed)"
          />
          <button type="button" class="all-settings" @click="openAllSettings">
            {{
              $t(($) => $.toolbar.phone.allPlaybackSettings, { ns: 'toolbar' })
            }}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  </div>
</template>

<style scoped>
.phone-playback {
  flex: none;
  padding: 4px 12px 6px;
  background: var(--chrome-surface);
  border-top: 1px solid var(--chrome-separator);
}
.unit-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 2px;
}
.unit-chip {
  display: inline-flex;
  max-width: 70%;
  min-height: 36px;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--primary);
  background: color-mix(in srgb, var(--primary) 12%, transparent);
}
.loop-toggle {
  display: inline-flex;
  width: 40px;
  height: 36px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
}
.loop-toggle[aria-pressed='true'] {
  color: var(--primary-foreground);
  background: var(--primary);
}
.controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 420px;
  margin: 0 auto;
}
.control {
  display: inline-flex;
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
}
.control:disabled {
  opacity: 0.35;
}
.control:active,
.loop-toggle:active,
.unit-chip:active {
  filter: brightness(0.92);
}
.play {
  display: inline-flex;
  width: 56px;
  height: 56px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: var(--primary-foreground);
  background: var(--primary);
}
.unit-list {
  flex: 0 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 0 8px 12px;
}
.unit-item {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  gap: 12px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 0.9375rem;
  text-align: start;
}
.unit-item[aria-current='true'] {
  color: var(--primary);
  font-weight: 500;
}
.unit-item:active {
  background: var(--muted);
}
.options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  padding: 0 16px 16px;
  overflow-y: auto;
  font-size: 0.875rem;
}
.options > * {
  flex: none;
}
.option-label {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  font-weight: 500;
}
.segmented {
  display: flex;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
}
.segmented button {
  flex: 1;
  min-width: 0;
  line-height: 1.2;
  overflow-wrap: anywhere;
  min-height: 44px;
  padding: 0 6px;
}
.segmented button + button {
  border-inline-start: 1px solid var(--border);
}
.segmented button[aria-checked='true'] {
  color: var(--primary-foreground);
  background: var(--primary);
}
.instruments {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.instruments button {
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
}
.instruments button[aria-checked='true'] {
  color: var(--primary-foreground);
  background: var(--primary);
  border-color: var(--primary);
}
.all-settings {
  min-height: 44px;
  margin-top: 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  font-weight: 500;
}
/* Landscape phones: one compact row so the score keeps its height. */
@media (max-height: 520px) {
  .phone-playback {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 2px 12px;
  }
  .unit-row {
    flex: 0 1 auto;
    min-width: 0;
    margin: 0;
  }
  .unit-chip {
    max-width: 220px;
  }
  .controls {
    flex: 1;
    margin: 0;
  }
  .play {
    width: 48px;
    height: 48px;
  }
  .control {
    width: 44px;
    height: 44px;
  }
}
</style>

<style>
.phone-sheet-content {
  max-width: none !important;
  max-height: 85dvh !important;
  padding-bottom: env(safe-area-inset-bottom);
  border-radius: 16px 16px 0 0;
}
</style>
