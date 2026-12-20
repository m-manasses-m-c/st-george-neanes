<template>
  <!-- Keys typed anywhere in here edit this rule, never the score. -->
  <div
    class="sign-editor flex flex-col gap-2"
    :class="{ 'sign-editor-phone': phone }"
    data-editor-shortcuts="ignore"
    @keydown="onKeydown"
    @keyup="onKeyup"
  >
    <div
      ref="strip"
      class="strip flex min-h-12 flex-wrap items-end gap-1 rounded-md border p-1"
      :class="{ 'strip-active': active }"
      tabindex="0"
      role="listbox"
      :aria-label="label"
      @focus="emit('activate')"
    >
      <button
        v-for="(sign, index) in signs"
        :key="index"
        type="button"
        role="option"
        class="sign rounded"
        :class="{ 'sign-selected': active && index === cursor }"
        :aria-selected="active && index === cursor"
        tabindex="-1"
        @click="selectSign(index)"
      >
        <SyllableNeumeBox
          class="neume"
          :note="toPreviewNote(sign)"
          :page-setup="pageSetup"
        />
      </button>
      <span
        v-if="!signs.length"
        class="self-center px-1 text-xs text-muted-foreground"
      >
        {{
          !active
            ? t(($) => $.toolbar.interpretation.noSigns, { ns: 'toolbar' })
            : phone
              ? t(($) => $.toolbar.interpretation.pickHint, { ns: 'toolbar' })
              : t(($) => $.toolbar.interpretation.typeHint, { ns: 'toolbar' })
        }}
      </span>
    </div>

    <template v-if="active">
      <div
        class="tools flex flex-wrap items-center gap-1"
        role="toolbar"
        :aria-label="
          t(($) => $.toolbar.interpretation.signTools, { ns: 'toolbar' })
        "
      >
        <Button
          v-for="tool in timeTools"
          :key="tool.neume"
          type="button"
          size="sm"
          class="tool"
          :variant="
            current && kind(current.timeNeume) === tool.neume
              ? 'default'
              : 'outline'
          "
          :disabled="!current"
          @click="toggleTime(tool.neume)"
        >
          {{ tool.label() }}
        </Button>
        <Button
          v-for="tool in gorgonTools"
          :key="tool.neume"
          type="button"
          size="sm"
          class="tool"
          :variant="
            current && kind(current.gorgonNeume) === tool.neume
              ? 'default'
              : 'outline'
          "
          :disabled="!current"
          @click="toggleGorgon(tool.neume)"
        >
          {{ tool.label() }}
        </Button>
        <span class="mx-1 h-6 w-px bg-border" aria-hidden="true" />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          class="tool"
          :disabled="cursor <= 0"
          :title="
            t(($) => $.toolbar.interpretation.moveSignLeft, { ns: 'toolbar' })
          "
          :aria-label="
            t(($) => $.toolbar.interpretation.moveSignLeft, { ns: 'toolbar' })
          "
          @click="moveSign(-1)"
        >
          <PhCaretLeft class="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          class="tool"
          :disabled="cursor < 0 || cursor >= signs.length - 1"
          :title="
            t(($) => $.toolbar.interpretation.moveSignRight, { ns: 'toolbar' })
          "
          :aria-label="
            t(($) => $.toolbar.interpretation.moveSignRight, { ns: 'toolbar' })
          "
          @click="moveSign(1)"
        >
          <PhCaretRight class="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          class="tool"
          :disabled="!current"
          :title="
            t(($) => $.toolbar.interpretation.removeSign, { ns: 'toolbar' })
          "
          :aria-label="
            t(($) => $.toolbar.interpretation.removeSign, { ns: 'toolbar' })
          "
          @click="removeSign"
        >
          <PhBackspace class="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          class="tool"
          :disabled="!signs.length"
          @click="clearSigns"
        >
          {{ t(($) => $.toolbar.interpretation.clearSigns, { ns: 'toolbar' }) }}
        </Button>
      </div>

      <div class="palette rounded-md border">
        <NeumeSelector
          :page-setup="pageSetup"
          :neume-keyboard="neumeKeyboard"
          @select-quantitative-neume="pickNeume"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { PhBackspace, PhCaretLeft, PhCaretRight } from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { computed, ref, watch } from 'vue';

import SyllableNeumeBox from '@/components/NeumeBoxSyllable.vue';
import NeumeSelector from '@/components/NeumeSelector.vue';
import { Button } from '@/components/ui/button';
import {
  onlyTakesBottomKlasma,
  onlyTakesTopGorgon,
} from '@/models/NeumeReplacements';
import type { QuantitativeNeume } from '@/models/Neumes';
import { GorgonNeume, TimeNeume } from '@/models/Neumes';
import type { PageSetup } from '@/models/PageSetup';
import type { InterpretationSign } from '@/services/audio/Interpretation';
import { toPreviewNote } from '@/services/audio/Interpretation';
import type { NeumeKeyboard } from '@/services/NeumeKeyboard';

const props = defineProps<{
  signs: InterpretationSign[];
  pageSetup: PageSetup;
  neumeKeyboard: NeumeKeyboard;
  active: boolean;
  label: string;
  /** Phone layout: one scrolling row of signs and tools, palette below. */
  phone?: boolean;
}>();

const emit = defineEmits<{
  'update:signs': [signs: InterpretationSign[]];
  activate: [];
}>();

const { t } = useTranslation();

const strip = ref<HTMLElement | null>(null);
// The selected sign: new neumes go after it, and the tools change it.
const cursor = ref(props.signs.length - 1);
const keyboardModifier = ref<string | null>(null);

const current = computed(() => props.signs[cursor.value] ?? null);

watch(
  () => props.signs.length,
  (length) => {
    if (cursor.value >= length) {
      cursor.value = length - 1;
    }
  },
);

// Klasma and gorgon drawn above or below the neume are the same sign.
const kind = (neume: string | null | undefined) =>
  neume?.replace(/_(Top|Bottom)$/, '') ?? null;

const timeTools = [
  {
    neume: 'Klasma',
    label: () => t(($) => $.model.neume.time.klasma, { ns: 'model' }),
  },
  {
    neume: TimeNeume.Hapli,
    label: () => t(($) => $.model.neume.time.hapli, { ns: 'model' }),
  },
  {
    neume: TimeNeume.Dipli,
    label: () => t(($) => $.model.neume.time.dipli, { ns: 'model' }),
  },
  {
    neume: TimeNeume.Tripli,
    label: () => t(($) => $.model.neume.time.tripli, { ns: 'model' }),
  },
];

const gorgonTools = [
  {
    neume: 'Gorgon',
    label: () => t(($) => $.model.neume.gorgon.gorgon, { ns: 'model' }),
  },
  {
    neume: GorgonNeume.Digorgon,
    label: () => t(($) => $.model.neume.gorgon.digorgon, { ns: 'model' }),
  },
  {
    neume: GorgonNeume.Trigorgon,
    label: () => t(($) => $.model.neume.gorgon.trigorgon, { ns: 'model' }),
  },
];

function commit(signs: InterpretationSign[]) {
  emit('update:signs', signs);
}

function selectSign(index: number) {
  cursor.value = index;
  strip.value?.focus();
}

function insertNeume(
  neume: QuantitativeNeume,
  secondaryGorgon?: GorgonNeume | null,
) {
  const sign: InterpretationSign = {
    quantitativeNeume: neume,
    timeNeume: null,
    gorgonNeume: null,
  };
  if (secondaryGorgon) {
    sign.secondaryGorgonNeume = secondaryGorgon;
  }
  const signs = [...props.signs];
  signs.splice(cursor.value + 1, 0, sign);
  cursor.value++;
  commit(signs);
}

// Picking from the palette keeps the keyboard on the signs for typing.
function pickNeume(
  neume: QuantitativeNeume,
  secondaryGorgon?: GorgonNeume | null,
) {
  insertNeume(neume, secondaryGorgon);
  strip.value?.focus({ preventScroll: true });
}

function updateCurrent(values: Partial<InterpretationSign>) {
  if (!current.value) {
    return;
  }
  commit(
    props.signs.map((sign, i) =>
      i === cursor.value ? { ...sign, ...values } : sign,
    ),
  );
}

function toggleTime(neume: string) {
  if (!current.value) {
    return;
  }
  if (kind(current.value.timeNeume) === neume) {
    updateCurrent({ timeNeume: null });
  } else if (neume === 'Klasma') {
    updateCurrent({
      timeNeume: onlyTakesBottomKlasma(current.value.quantitativeNeume)
        ? TimeNeume.Klasma_Bottom
        : TimeNeume.Klasma_Top,
    });
  } else {
    updateCurrent({ timeNeume: neume as TimeNeume });
  }
}

function toggleGorgon(neume: string) {
  if (!current.value) {
    return;
  }
  if (kind(current.value.gorgonNeume) === neume) {
    updateCurrent({ gorgonNeume: null });
  } else if (neume === 'Gorgon') {
    updateCurrent({ gorgonNeume: GorgonNeume.Gorgon_Top });
  } else {
    updateCurrent({ gorgonNeume: neume as GorgonNeume });
  }
}

// Cycles through the gorgons a keyboard shortcut offers, then removes it,
// the same way typing on a note in the score does.
function cycleGorgon(neumes: GorgonNeume[]) {
  if (!current.value) {
    return;
  }
  const options = neumes.filter(
    (neume) =>
      neume !== GorgonNeume.Gorgon_Bottom ||
      !onlyTakesTopGorgon(current.value!.quantitativeNeume),
  );
  const index = options.indexOf(current.value.gorgonNeume as GorgonNeume);
  updateCurrent({
    gorgonNeume: index === -1 ? options[0] : (options[index + 1] ?? null),
  });
}

function moveSign(delta: number) {
  const target = cursor.value + delta;
  if (!current.value || target < 0 || target >= props.signs.length) {
    return;
  }
  const signs = [...props.signs];
  [signs[cursor.value], signs[target]] = [signs[target], signs[cursor.value]];
  cursor.value = target;
  commit(signs);
}

function removeSign() {
  if (!current.value) {
    return;
  }
  commit(props.signs.filter((_, i) => i !== cursor.value));
  cursor.value = Math.max(cursor.value - 1, props.signs.length > 1 ? 0 : -1);
}

function clearSigns() {
  cursor.value = -1;
  commit([]);
}

// Typing uses the same neume keyboard as the score.
function onKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  const keyboard = props.neumeKeyboard;
  let handled = true;

  // A modifier key can also be a sign of its own (G alone adds a gorgon),
  // so it is looked up as a sign too, the same way the score does.
  const isModifier = keyboard.isModifier(event.code);
  if (isModifier) {
    keyboardModifier.value = event.code;
  }

  if (isModifier) {
    typeSign(event);
  } else if (event.code === 'Backspace' || event.code === 'Delete') {
    removeSign();
  } else if (event.code === 'ArrowLeft') {
    cursor.value = Math.max(cursor.value - 1, props.signs.length ? 0 : -1);
  } else if (event.code === 'ArrowRight') {
    cursor.value = Math.min(cursor.value + 1, props.signs.length - 1);
  } else if (event.code === 'Home') {
    cursor.value = props.signs.length ? 0 : -1;
  } else if (event.code === 'End') {
    cursor.value = props.signs.length - 1;
  } else {
    handled = typeSign(event);
  }

  if (handled) {
    event.preventDefault();
    event.stopPropagation();
  }
}

function typeSign(event: KeyboardEvent) {
  const keyboard = props.neumeKeyboard;
  const modifier = keyboardModifier.value;

  const quantitative = keyboard.findQuantitativeMapping(event, modifier);
  if (quantitative != null && quantitative.acceptsLyricsOption == null) {
    insertNeume(quantitative.neume as QuantitativeNeume);
    return true;
  }
  if (event.repeat || !current.value) {
    return false;
  }
  if (modifier == null && keyboard.isKlasma(event.code)) {
    toggleTime('Klasma');
    return true;
  }
  const gorgon = keyboard.findGorgonMapping(event, modifier);
  if (gorgon != null) {
    cycleGorgon(gorgon.neumes as GorgonNeume[]);
    return true;
  }
  const hapli = keyboard.findHapliMapping(event, modifier);
  if (hapli != null && hapli.neume !== TimeNeume.Koronis) {
    toggleTime(hapli.neume as TimeNeume);
    return true;
  }
  return false;
}

function onKeyup(event: KeyboardEvent) {
  if (keyboardModifier.value === event.code) {
    keyboardModifier.value = null;
  }
}
</script>

<style scoped>
.sign-editor-phone {
  min-height: 0;
}

.sign-editor-phone .strip {
  flex-wrap: nowrap;
  overflow-x: auto;
  min-height: 4.5rem;
  flex-shrink: 0;
}

.sign-editor-phone .neume {
  --zoom: 1.35;
}

.sign-editor-phone .tools {
  flex-wrap: nowrap;
  overflow-x: auto;
  flex-shrink: 0;
  padding-bottom: 2px;
  scrollbar-width: none;
}

.sign-editor-phone .tools > * {
  flex-shrink: 0;
}

.sign-editor-phone .palette {
  flex: 1;
  min-height: 8rem;
  max-height: none;
}

/* Phone held sideways: signs and tools on the left, palette on the right. */
@media (max-height: 520px) {
  .sign-editor-phone {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
    grid-template-rows: auto minmax(0, 1fr);
    gap: 0.5rem;
  }

  .sign-editor-phone .strip {
    min-height: 3.5rem;
  }

  .sign-editor-phone .neume {
    --zoom: 1.1;
  }

  .sign-editor-phone .tools {
    flex-wrap: wrap;
    align-content: flex-start;
    overflow: auto;
  }

  .sign-editor-phone .palette {
    grid-column: 2;
    grid-row: 1 / 3;
    min-height: 0;
  }
}

.strip {
  outline: none;
}

.strip-active,
.strip:focus-visible {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
}

.sign {
  padding: 0.125rem 0.25rem;
  cursor: pointer;
}

.sign-selected {
  background-color: color-mix(in oklch, var(--primary) 18%, transparent);
  box-shadow: inset 0 0 0 1px var(--primary);
}

.neume {
  --zoom: 1;
}

.palette {
  max-height: 22rem;
  overflow: auto;
}

@media (pointer: coarse) {
  .tool {
    min-width: 44px;
    min-height: 44px;
  }

  .sign {
    min-width: 44px;
    min-height: 44px;
  }
}
</style>
