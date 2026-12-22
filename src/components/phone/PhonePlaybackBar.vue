<script setup lang="ts">
import {
  PhArrowsOut,
  PhCaretUp,
  PhCheck,
  PhMinus,
  PhPause,
  PhPlay,
  PhPlus,
  PhRepeat,
  PhSkipBack,
  PhSkipForward,
  PhSpeakerHigh,
  PhStop,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { computed, ref, watch } from 'vue';

import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field';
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
import {
  getNoteFrequency,
  type Tuning,
  TUNING_NOTES,
  type TuningNote,
} from '@/services/audio/tuning';

const props = defineProps<{
  audioState: AudioState;
  units: PracticeUnit[];
  currentUnit: PracticeUnit | undefined;
  mode: PlaybackOptions['mode'];
  instrument: PlaybackInstrument;
  speed: number;
  tuning: Tuning;
  diatonicIntervals: number[];
}>();

const loop = defineModel<boolean>('loop', { required: true });

const emit = defineEmits<{
  (event: 'play'): void;
  (event: 'stop'): void;
  (event: 'pick-unit', unit: PracticeUnit): void;
  (event: 'update:mode', mode: PlaybackOptions['mode']): void;
  (event: 'update:instrument', instrument: PlaybackInstrument): void;
  (event: 'update:speed', speed: number): void;
  (event: 'update:tuning', tuning: Tuning): void;
  (event: 'test-tone'): void;
  (event: 'full-screen'): void;
  (event: 'open-settings'): void;
}>();

const { t, i18next } = useTranslation();
const practiceTitle = usePracticeTitle();
const unitsOpen = ref(false);
// The option whose sheet is open.
const openOption = ref<'tracks' | 'instrument' | 'speed' | 'tuning' | null>(
  null,
);
// Follows the finger on the slider; playback changes once it lets go.
const draftSpeed = ref(props.speed);
watch(
  () => props.speed,
  (speed) => (draftSpeed.value = speed),
);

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

const percent = (value: number) => `${Math.round(value * 100)}%`;
const hertz = (note: TuningNote) =>
  getNoteFrequency(props.tuning, note, props.diatonicIntervals).toLocaleString(
    i18next.language,
    { maximumFractionDigits: 1 },
  );
const trackNames = computed(() => ({
  both: t(($) => $.toolbar.phone.tracksBoth, { ns: 'toolbar' }),
  melody: t(($) => $.toolbar.phone.tracksMelody, { ns: 'toolbar' }),
  ison: t(($) => $.toolbar.phone.tracksIson, { ns: 'toolbar' }),
}));
const options = computed(() => [
  {
    id: 'tracks' as const,
    label: t(($) => $.dialog.playbackSettings.tracks, { ns: 'dialog' }),
    value: trackNames.value[props.mode],
  },
  {
    id: 'instrument' as const,
    label: t(($) => $.dialog.playbackSettings.instrument, { ns: 'dialog' }),
    value: t(($) => $.dialog.playbackSettings.instruments[props.instrument], {
      ns: 'dialog',
    }),
  },
  {
    id: 'speed' as const,
    label: t(($) => $.toolbar.main.speed, { ns: 'toolbar' }),
    value: percent(props.speed),
  },
  {
    id: 'tuning' as const,
    label: t(($) => $.toolbar.phone.tuning, { ns: 'toolbar' }),
    value: `${t(($) => $.model.note[props.tuning.note], { ns: 'model' })} ${hertz(props.tuning.note)}`,
  },
]);
const optionTitle = computed(
  () => options.value.find(({ id }) => id === openOption.value)?.label,
);

function nudgeSpeed(change: number) {
  const speed = Math.min(3, Math.max(0.1, props.speed + change));
  emit('update:speed', Math.round(speed * 20) / 20);
}

// Changing the note alone keeps the pitch: it starts at the frequency it
// already had.
function pickTuningNote(note: TuningNote) {
  emit('update:tuning', {
    note,
    frequency: getNoteFrequency(props.tuning, note, props.diatonicIntervals),
  });
}

function setFrequency(frequency: number | undefined) {
  if (frequency !== undefined && frequency > 0) {
    emit('update:tuning', { ...props.tuning, frequency });
  }
}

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
  openOption.value = null;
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
    <div class="option-chips">
      <button
        v-for="option in options"
        :key="option.id"
        type="button"
        aria-haspopup="dialog"
        @click="openOption = option.id"
      >
        <span class="chip-label">{{ option.label }}</span>
        <span class="chip-value">{{ option.value }}</span>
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
        v-if="units.length"
        type="button"
        class="control"
        :disabled="unitIndex === 0"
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
        v-if="units.length"
        type="button"
        class="control"
        :disabled="unitIndex === units.length - 1"
        :aria-label="$t(($) => $.toolbar.phone.nextUnit, { ns: 'toolbar' })"
        @click="step(1)"
      >
        <PhSkipForward weight="fill" class="size-6" />
      </button>
      <button
        type="button"
        class="control"
        :aria-label="$t(($) => $.toolbar.phone.fullScreen, { ns: 'toolbar' })"
        @click="emit('full-screen')"
      >
        <PhArrowsOut class="size-6" />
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

    <Sheet
      :open="openOption !== null"
      @update:open="$event || (openOption = null)"
    >
      <SheetContent
        side="bottom"
        class="phone-sheet-content"
        :aria-describedby="undefined"
      >
        <SheetHeader>
          <SheetTitle class="text-base">{{ optionTitle }}</SheetTitle>
        </SheetHeader>
        <div class="options">
          <div
            v-if="openOption === 'tracks'"
            class="segmented"
            role="radiogroup"
          >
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
          <div
            v-else-if="openOption === 'instrument'"
            class="choices"
            role="radiogroup"
          >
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
          <template v-else-if="openOption === 'speed'">
            <div class="speed-value">{{ percent(draftSpeed) }}</div>
            <div class="speed-row">
              <button
                type="button"
                :disabled="speed <= 0.1"
                :aria-label="
                  $t(($) => $.toolbar.phone.slower, { ns: 'toolbar' })
                "
                @click="nudgeSpeed(-0.05)"
              >
                <PhMinus class="size-5" />
              </button>
              <Slider
                class="flex-1 py-3"
                :min="0.1"
                :max="3"
                :step="0.05"
                :model-value="[draftSpeed]"
                @update:model-value="draftSpeed = $event?.[0] ?? draftSpeed"
                @value-commit="emit('update:speed', $event[0])"
              />
              <button
                type="button"
                :disabled="speed >= 3"
                :aria-label="
                  $t(($) => $.toolbar.phone.faster, { ns: 'toolbar' })
                "
                @click="nudgeSpeed(0.05)"
              >
                <PhPlus class="size-5" />
              </button>
            </div>
            <div class="choices">
              <button
                v-for="value in [0.5, 0.75, 1, 1.25]"
                :key="value"
                type="button"
                :aria-pressed="speed === value"
                @click="emit('update:speed', value)"
              >
                {{ percent(value) }}
              </button>
            </div>
          </template>
          <template v-else-if="openOption === 'tuning'">
            <p class="text-muted-foreground">
              {{
                $t(($) => $.dialog.playbackSettings.tuningDescription, {
                  ns: 'dialog',
                })
              }}
            </p>
            <div class="tuning-notes" role="radiogroup">
              <button
                v-for="note in TUNING_NOTES"
                :key="note"
                type="button"
                role="radio"
                :aria-checked="tuning.note === note"
                @click="pickTuningNote(note)"
              >
                <span class="font-medium">
                  {{ $t(($) => $.model.note[note], { ns: 'model' }) }}
                </span>
                <span class="text-xs tabular-nums">{{ hertz(note) }}</span>
              </button>
            </div>
            <div class="tuning-row">
              <NumberField
                class="flex-1"
                :min="20"
                :max="2000"
                :step="1"
                :step-snapping="false"
                :format-options="{ maximumFractionDigits: 1 }"
                :model-value="tuning.frequency"
                @update:model-value="setFrequency"
              >
                <NumberFieldContent>
                  <NumberFieldDecrement />
                  <NumberFieldInput
                    :aria-label="
                      $t(($) => $.dialog.playbackSettings.tuningHertz, {
                        ns: 'dialog',
                      })
                    "
                  />
                  <NumberFieldIncrement />
                </NumberFieldContent>
              </NumberField>
              <span>
                {{
                  $t(($) => $.dialog.playbackSettings.hertz, { ns: 'dialog' })
                }}
              </span>
              <button
                type="button"
                class="all-settings px-4"
                @click="emit('test-tone')"
              >
                <PhSpeakerHigh class="me-1 inline size-5" />
                {{
                  $t(($) => $.dialog.playbackSettings.test, { ns: 'dialog' })
                }}
              </button>
            </div>
          </template>
          <button
            type="button"
            class="all-settings mt-2"
            @click="openAllSettings"
          >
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
.option-chips {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  max-width: 520px;
  margin: 2px auto 4px;
}
.option-chips button {
  display: flex;
  min-width: 0;
  min-height: 44px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2px 4px;
  border-radius: 10px;
  background: var(--muted);
  line-height: 1.2;
}
.chip-label,
.chip-value {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip-label {
  font-size: 0.6875rem;
  color: var(--muted-foreground);
}
.chip-value {
  font-size: 0.8125rem;
  font-weight: 500;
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
.unit-chip:active,
.option-chips button:active {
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
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.choices button {
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
}
.choices button:is([aria-checked='true'], [aria-pressed='true']) {
  color: var(--primary-foreground);
  background: var(--primary);
  border-color: var(--primary);
}
.speed-value {
  font-size: 1.5rem;
  font-weight: 600;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.speed-row,
.tuning-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.speed-row button {
  display: inline-flex;
  flex: none;
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 999px;
}
.speed-row button:disabled {
  opacity: 0.35;
}
.tuning-notes {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}
.tuning-notes button {
  display: flex;
  min-height: 52px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.tuning-notes button[aria-checked='true'] {
  color: var(--primary-foreground);
  background: var(--primary);
}
.tuning-row {
  flex-wrap: wrap;
  gap: 8px;
}
.tuning-row :deep([data-slot='number-field']) {
  flex: 1 1 110px;
}
.tuning-row :deep(input) {
  height: 44px;
  padding-inline: 44px;
  font-size: 1rem;
}
.all-settings {
  min-height: 44px;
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
    max-width: 150px;
  }
  .option-chips {
    flex: 1 1 0;
    min-width: 0;
    margin: 0;
  }
  .option-chips button {
    min-height: 38px;
  }
  .controls {
    flex: none;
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
