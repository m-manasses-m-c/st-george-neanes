<template>
  <Toolbar class="chrome-toolbar" loop>
    <ToolbarButton
      v-if="canAuto"
      variant="secondary"
      class="chrome-button is-text"
      :class="{ selected: element.auto }"
      :aria-pressed="element.auto"
      @click="
        $emit('update', {
          auto: !element.auto,
        } as Partial<MartyriaElement>)
      "
    >
      {{ $t(($) => $.toolbar.martyria.auto, { ns: 'toolbar' }) }}
    </ToolbarButton>
    <Select :model-value="currentNote" @update:model-value="onNoteChanged">
      <SelectTrigger
        class="h-8 w-28"
        :aria-label="$t(($) => $.toolbar.martyria.note, { ns: 'toolbar' })"
      >
        <SelectValue>
          <span v-if="selectedNoteOption" class="martyria-note-option">
            <span
              class="martyria-note-glyph"
              :style="martyriaSelectGlyphStyle"
              >{{ selectedNoteOption.glyph }}</span
            >
            <span class="martyria-note-name">{{
              $t(selectedNoteOption.displayName, { ns: 'model' })
            }}</span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem
            v-for="note in noteOptions"
            :key="note.key"
            :value="note.key"
            :text-value="$t(note.displayName, { ns: 'model' })"
          >
            <span class="martyria-note-option">
              <span
                class="martyria-note-glyph"
                :style="martyriaSelectGlyphStyle"
                >{{ note.glyph }}</span
              >
              <span class="martyria-note-name">{{
                $t(note.displayName, { ns: 'model' })
              }}</span>
            </span>
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
    <Select :model-value="currentScale" @update:model-value="onScaleChanged">
      <SelectTrigger
        class="h-8 w-36"
        :aria-label="$t(($) => $.toolbar.martyria.scale, { ns: 'toolbar' })"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem
            v-for="scale in scaleOptions"
            :key="scale.key"
            :value="scale.key"
          >
            {{ $t(scale.displayName, { ns: 'model' }) }}
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
    <ToolbarSeparator />
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicNiLow_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicNiLow_Top)"
      >
        <NeumeIcon name="fthora-diatonic-ni-low" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicPa_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicPa_Top)"
      >
        <NeumeIcon name="fthora-diatonic-pa" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicVou_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicVou_Top)"
      >
        <NeumeIcon name="fthora-diatonic-vou" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicGa_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicGa_Top)"
      >
        <NeumeIcon name="fthora-diatonic-ga" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicThi_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicThi_Top)"
      >
        <NeumeIcon name="fthora-diatonic-di" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicKe_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicKe_Top)"
      >
        <NeumeIcon name="fthora-diatonic-ke" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicZo_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicZo_Top)"
      >
        <NeumeIcon name="fthora-diatonic-zo" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.DiatonicNiHigh_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.DiatonicNiHigh_Top)"
      >
        <NeumeIcon name="fthora-diatonic-ni-high" />
      </ToolbarButton>
    </AppTooltip>
    <ToolbarSeparator />
    <AppTooltip :tooltip="tooltip(Fthora.SoftChromaticThi_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.SoftChromaticThi_Top)"
      >
        <NeumeIcon name="fthora-soft-chromatic-di" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.SoftChromaticPa_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.SoftChromaticPa_Top)"
      >
        <NeumeIcon name="fthora-soft-chromatic-ke" />
      </ToolbarButton>
    </AppTooltip>
    <ToolbarSeparator />
    <AppTooltip :tooltip="tooltip(Fthora.HardChromaticPa_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.HardChromaticPa_Top)"
      >
        <NeumeIcon name="fthora-hard-chromatic-pa" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="tooltip(Fthora.HardChromaticThi_Top)">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        @click="updateFthora(Fthora.HardChromaticThi_Top)"
      >
        <NeumeIcon name="fthora-hard-chromatic-di" />
      </ToolbarButton>
    </AppTooltip>
    <ToolbarSeparator />
    <AppTooltip :tooltip="enharmonicTitle">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        :aria-disabled="enharmonicDisabled"
        @click="!enharmonicDisabled && updateFthora(Fthora.Enharmonic_Top)"
      >
        <NeumeIcon name="fthora-enharmonic" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="generalFlatTitle">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        :aria-disabled="generalFlatDisabled"
        @click="!generalFlatDisabled && updateFthora(Fthora.GeneralFlat_Top)"
      >
        <NeumeIcon name="fthora-general-flat" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="generalSharpTitle">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        :aria-disabled="generalSharpDisabled"
        @click="!generalSharpDisabled && updateFthora(Fthora.GeneralSharp_Top)"
      >
        <NeumeIcon name="fthora-general-sharp" />
      </ToolbarButton>
    </AppTooltip>
    <ToolbarSeparator />
    <AppTooltip :tooltip="zygosTitle">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        :aria-disabled="zygosDisabled"
        @click="!zygosDisabled && updateFthora(Fthora.Zygos_Top)"
      >
        <NeumeIcon name="fthora-zygos" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="klitonTitle">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        :aria-disabled="klitonDisabled"
        @click="!klitonDisabled && updateFthora(Fthora.Kliton_Top)"
      >
        <NeumeIcon name="fthora-kliton" />
      </ToolbarButton>
    </AppTooltip>
    <AppTooltip :tooltip="spathiTitle">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        :aria-disabled="spathiDisabled"
        @click="!spathiDisabled && updateFthora(Fthora.Spathi_Top)"
      >
        <NeumeIcon name="fthora-spathi" />
      </ToolbarButton>
    </AppTooltip>
    <ToolbarSeparator />
    <ButtonWithMenu
      :options="barlineMenuOptions"
      :tooltip="tooltip(MeasureBar.MeasureBarRight)"
      @select="$emit('update:measureBar', $event)"
    />
    <ToolbarSeparator />
    <ButtonWithMenu
      class="btnMenuTempoLeft"
      img-size="28px"
      :options="tempoMenuOptions"
      :tooltip="$t(($) => $.toolbar.martyria.tempoLeft, { ns: 'toolbar' })"
      @select="$emit('update:tempoLeft', $event)"
    />
    <ButtonWithMenu
      class="btnMenuTempoAbove"
      img-size="24px"
      :options="tempoMenuOptionsAbove"
      :tooltip="$t(($) => $.toolbar.martyria.tempo, { ns: 'toolbar' })"
      @select="$emit('update:tempo', $event)"
    />
    <ButtonWithMenu
      class="btnMenuTempoRight"
      img-size="28px"
      :options="tempoMenuOptions"
      :tooltip="$t(($) => $.toolbar.martyria.tempoRight, { ns: 'toolbar' })"
      @select="$emit('update:tempoRight', $event)"
    />
    <ToolbarSeparator />
    <AppTooltip :tooltip="alignRightTooltip">
      <ToolbarButton
        variant="secondary"
        class="chrome-button"
        :class="{ selected: element.alignRight }"
        @click="
          $emit('update', {
            alignRight: !element.alignRight,
          } as Partial<MartyriaElement>)
        "
      >
        <PhAlignRight class="size-4" weight="duotone" />
      </ToolbarButton>
    </AppTooltip>
    <template v-if="element.alignRight">
      <ToolbarSeparator />
      <ButtonWithMenu
        :options="quantitativeNeumeOptions"
        :tooltip="$t(($) => $.toolbar.common.neume, { ns: 'toolbar' })"
        @select="$emit('update:quantitativeNeume', $event)"
      />
      <template v-if="element.quantitativeNeume != null">
        <ToolbarSeparator />
        <span :id="neumeSelectLabelId" class="chrome-toolbar-label">{{
          $t(($) => $.toolbar.neume.neumeSelect, { ns: 'toolbar' })
        }}</span>
        <ToolbarToggleGroup
          type="single"
          :model-value="innerNeume"
          :aria-labelledby="neumeSelectLabelId"
          @update:model-value="updateInnerNeume"
        >
          <ToolbarToggleItem
            :value="NeumeSelection.Primary"
            class="chrome-button"
            :aria-label="NeumeSelection.Primary"
          >
            <span :style="martyriaPreviewStyle">
              <Neume :neume="element.note" :style="martyriaGlyphStyle" />
              <Neume :neume="element.rootSign" :style="martyriaGlyphStyle" />
            </span>
          </ToolbarToggleItem>
          <ToolbarToggleItem
            :value="NeumeSelection.Secondary"
            class="chrome-button"
            :aria-label="NeumeSelection.Secondary"
          >
            <Neume
              :neume="element.quantitativeNeume"
              :style="quantitativeNeumePreviewStyle"
            />
          </ToolbarToggleItem>
        </ToolbarToggleGroup>
      </template>
    </template>
  </Toolbar>
</template>

<script setup lang="ts">
import { PhAlignRight } from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import type { AcceptableValue } from 'reka-ui';
import type { PropType } from 'vue';
import { computed, useId } from 'vue';

import type { AppTooltipValue } from '@/components/AppTooltip.types';
import AppTooltip from '@/components/AppTooltip.vue';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
  ToolbarToggleGroup,
  ToolbarToggleItem,
} from '@/components/ui/toolbar';
import type { MartyriaElement } from '@/models/Element';
import {
  getFthoraLabelSelector,
  getNoteLabelSelector,
  getScaleLabelSelector,
} from '@/models/NeumeI18nMappings';
import {
  Fthora,
  MeasureBar,
  NeumeSelection,
  Note,
  QuantitativeNeume,
  TempoSign,
} from '@/models/Neumes';
import { getNeumeValue } from '@/models/NeumeValues';
import type { PageSetup } from '@/models/PageSetup';
import { getNoteFromValue, getNoteValue, Scale } from '@/models/Scales';
import { LayoutService } from '@/services/LayoutService';
import type { NeumeKeyboard } from '@/services/NeumeKeyboard';
import { NeumeMappingService } from '@/services/NeumeMappingService';
import { TextMeasurementService } from '@/services/TextMeasurementService';
import { isElectron } from '@/utils/isElectron';

import type { ButtonWithMenuOption } from './ButtonWithMenu.types';
import ButtonWithMenu from './ButtonWithMenu.vue';
import Neume from './NeumeGlyph.vue';
import NeumeIcon from './NeumeIcon.vue';

const quantitativeNeumeOptionsList = [
  QuantitativeNeume.Hamili,
  QuantitativeNeume.ElaphronPlusApostrophos,
  QuantitativeNeume.Elaphron,
  QuantitativeNeume.RunningElaphron,
  QuantitativeNeume.Apostrophos,
  QuantitativeNeume.OligonPlusHypsiliPlusKentimaVertical,
  QuantitativeNeume.OligonPlusHypsiliLeft,
  QuantitativeNeume.OligonPlusHypsiliRight,
  QuantitativeNeume.OligonPlusKentimaAbove,
  QuantitativeNeume.OligonPlusKentima,
  QuantitativeNeume.KentemataPlusOligon,
];

const quantitativeNeumeOptions: ButtonWithMenuOption[] =
  quantitativeNeumeOptionsList.map((x) => {
    return { neume: x, text: NeumeMappingService.getMapping(x).text };
  });

const tempoMenuOptions: ButtonWithMenuOption[] = [
  {
    neume: TempoSign.VeryQuick,
    icon: 'agogi-poli-gorgi',
  },
  {
    neume: TempoSign.Quicker,
    icon: 'agogi-gorgoteri',
  },
  {
    neume: TempoSign.Quick,
    icon: 'agogi-gorgi',
  },
  {
    neume: TempoSign.Medium,
    icon: 'agogi-mesi',
  },
  {
    neume: TempoSign.Moderate,
    icon: 'agogi-metria',
  },
  {
    neume: TempoSign.Slow,
    icon: 'agogi-argi',
  },
  {
    neume: TempoSign.Slower,
    icon: 'agogi-argoteri',
  },
  {
    neume: TempoSign.VerySlow,
    icon: 'agogi-poli-argi',
  },
];

const tempoMenuOptionsAbove: ButtonWithMenuOption[] = [
  {
    neume: TempoSign.VeryQuickAbove,
    icon: 'agogi-poli-gorgi',
  },
  {
    neume: TempoSign.QuickerAbove,
    icon: 'agogi-gorgoteri',
  },
  {
    neume: TempoSign.QuickAbove,
    icon: 'agogi-gorgi',
  },
  {
    neume: TempoSign.MediumAbove,
    icon: 'agogi-mesi',
  },
  {
    neume: TempoSign.ModerateAbove,
    icon: 'agogi-metria',
  },
  {
    neume: TempoSign.SlowAbove,
    icon: 'agogi-argi',
  },
  {
    neume: TempoSign.SlowerAbove,
    icon: 'agogi-argoteri',
  },
  {
    neume: TempoSign.VerySlowAbove,
    icon: 'agogi-poli-argi',
  },
];

const barlineMenuOptions: ButtonWithMenuOption[] = [
  {
    neume: MeasureBar.MeasureBarShortTheseos,
    icon: 'barline-short-theseos',
  },
  {
    neume: MeasureBar.MeasureBarShortDouble,
    icon: 'barline-short-double',
  },
  {
    neume: MeasureBar.MeasureBarTop,
    icon: 'barline-short-single',
  },
  {
    neume: MeasureBar.MeasureBarTheseos,
    icon: 'barline-theseos',
  },
  {
    neume: MeasureBar.MeasureBarDouble,
    icon: 'barline-double',
  },
  {
    neume: MeasureBar.MeasureBarRight,
    icon: 'barline-single',
  },
];

const props = defineProps({
  element: {
    type: Object as PropType<MartyriaElement>,
    required: true,
  },
  pageSetup: {
    type: Object as PropType<PageSetup>,
    required: true,
  },
  innerNeume: {
    type: String as PropType<NeumeSelection>,
    required: true,
  },
  layoutRevision: {
    type: Number,
    required: true,
  },
  neumeKeyboard: {
    type: Object as PropType<NeumeKeyboard>,
    required: true,
  },
  canAuto: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits([
  'update',
  'update:fthora',
  'update:innerNeume',
  'update:measureBar',
  'update:quantitativeNeume',
  'update:tempoLeft',
  'update:tempo',
  'update:tempoRight',
]);

const neumeSelectLabelId = useId();
const martyriaPreviewFontSize = 24;
const quantitativeNeumePreviewFontSize = 16;

const { t } = useTranslation();

const scaleOptions = Object.values(Scale).map((x) => ({
  key: x,
  displayName: getScaleLabelSelector(x),
}));

const currentNote = computed(() => {
  void props.layoutRevision;
  return props.element.note;
});

const currentScale = computed(() => {
  void props.layoutRevision;
  return props.element.scale;
});

const noteOptions = computed(() => {
  const scale = currentScale.value;
  const override = props.element.rootSignOverride;
  return Object.values(Note).map((note) => {
    const value = getNoteValue(note);
    const rootSign = LayoutService.getRootSign(scale, value, value, override);
    return {
      key: note,
      displayName: getNoteLabelSelector(note),
      glyph:
        NeumeMappingService.getMapping(note).text +
        NeumeMappingService.getMapping(rootSign).text,
    };
  });
});

const selectedNoteOption = computed(() =>
  noteOptions.value.find((option) => option.key === currentNote.value),
);

const martyriaSelectGlyphStyle = computed(() => ({
  fontFamily: props.pageSetup.neumeDefaultFontFamily,
}));

function onNoteChanged(value: AcceptableValue) {
  if (Object.values(Note).includes(value as Note)) {
    emit('update', {
      note: value as Note,
      auto: false,
    } as Partial<MartyriaElement>);
  }
}

function onScaleChanged(value: AcceptableValue) {
  if (Object.values(Scale).includes(value as Scale)) {
    emit('update', {
      scale: value as Scale,
      auto: false,
    } as Partial<MartyriaElement>);
  }
}

const martyriaGlyphStyle = computed(() => ({
  fontFamily: props.pageSetup.neumeDefaultFontFamily,
  fontSize: `${martyriaPreviewFontSize}px`,
}));

const quantitativeNeumePreviewStyle = computed(() => ({
  fontFamily: props.pageSetup.neumeDefaultFontFamily,
  fontSize: `${quantitativeNeumePreviewFontSize}px`,
}));

const martyriaPreviewMeasurement = computed(() => ({
  // Layout updates derived martyria fields on the raw model. The editor
  // increments this revision when LayoutService marks the element as updated.
  layoutRevision: props.layoutRevision,
  text: [props.element.note, props.element.rootSign]
    .map((neume) => NeumeMappingService.getMapping(neume).text)
    .join(''),
}));

const martyriaPreviewStyle = computed(() => {
  const fontFamily = props.pageSetup.neumeDefaultFontFamily;
  const font = `${martyriaPreviewFontSize}px ${fontFamily}`;
  const { text } = martyriaPreviewMeasurement.value;
  const bounds = TextMeasurementService.getInkBounds(text, font);
  const fontCenter = (bounds.fontDescent - bounds.fontAscent) / 2;
  const inkCenter = (bounds.inkDescent - bounds.inkAscent) / 2;

  // The normal line box adds symmetric leading around the font box, but neume
  // ink is vertically asymmetric within it. Align the measured font and ink
  // centers without changing the line height or using a font-specific offset.
  return {
    transform: `translateY(${fontCenter - inkCenter}px)`,
  };
});

const fthoraNote = computed(() => {
  if (
    props.innerNeume === NeumeSelection.Secondary &&
    props.element.alignRight &&
    props.element.quantitativeNeume != null
  ) {
    return getNoteFromValue(
      getNoteValue(props.element.note) +
        getNeumeValue(props.element.quantitativeNeume)!,
    );
  }

  return props.element.note;
});

const spathiDisabled = computed(
  () =>
    !props.pageSetup.noFthoraRestrictions &&
    fthoraNote.value !== Note.Ke &&
    fthoraNote.value !== Note.Ga,
);

const spathiTitle = computed(() =>
  spathiDisabled.value
    ? t(($) => $.toolbar.common.spathiDisabled, { ns: 'toolbar' })
    : tooltip(Fthora.Spathi_Top),
);

const klitonDisabled = computed(
  () => !props.pageSetup.noFthoraRestrictions && fthoraNote.value !== Note.Thi,
);

const klitonTitle = computed(() =>
  klitonDisabled.value
    ? t(($) => $.toolbar.common.klitonDisabled, { ns: 'toolbar' })
    : tooltip(Fthora.Kliton_Top),
);

const zygosDisabled = computed(
  () => !props.pageSetup.noFthoraRestrictions && fthoraNote.value !== Note.Thi,
);

const zygosTitle = computed(() =>
  zygosDisabled.value
    ? t(($) => $.toolbar.common.zygosDisabled, { ns: 'toolbar' })
    : tooltip(Fthora.Zygos_Top),
);

const enharmonicDisabled = computed(
  () =>
    !props.pageSetup.noFthoraRestrictions &&
    fthoraNote.value !== Note.Zo &&
    fthoraNote.value !== Note.ZoHigh &&
    fthoraNote.value !== Note.Vou &&
    fthoraNote.value !== Note.VouHigh &&
    fthoraNote.value !== Note.Ga,
);

const enharmonicTitle = computed(() =>
  enharmonicDisabled.value
    ? t(($) => $.toolbar.common.enharmonicDisabled, { ns: 'toolbar' })
    : tooltip(Fthora.Enharmonic_Top),
);

const generalFlatDisabled = computed(
  () => !props.pageSetup.noFthoraRestrictions && fthoraNote.value !== Note.Ke,
);

const generalFlatTitle = computed(() =>
  generalFlatDisabled.value
    ? t(($) => $.toolbar.common.generalFlatDisabled, {
        ns: 'toolbar',
      })
    : tooltip(Fthora.GeneralFlat_Top),
);

const generalSharpDisabled = computed(
  () => !props.pageSetup.noFthoraRestrictions && fthoraNote.value !== Note.Ga,
);

function updateFthora(fthora: Fthora) {
  const variations = props.neumeKeyboard.findMappingForNeume(fthora)?.neumes;

  emit('update:fthora', (variations ?? [fthora]) as Fthora[]);
}

function updateInnerNeume(value: unknown) {
  if (Object.values(NeumeSelection).includes(value as NeumeSelection)) {
    emit('update:innerNeume', value);
  }
}

const generalSharpTitle = computed(() =>
  generalSharpDisabled.value
    ? t(($) => $.toolbar.common.generalSharpDisabled, {
        ns: 'toolbar',
      })
    : tooltip(Fthora.GeneralSharp_Top),
);

const alignRightTooltip = computed((): AppTooltipValue => ({
  label: t(($) => $.toolbar.common.alignRight, { ns: 'toolbar' }),
  shortcut: isElectron()
    ? props.neumeKeyboard.getMartyriaRightAlignTooltipKeys()
    : undefined,
}));

function translateNeumeDisplayName(neume: Fthora | MeasureBar.MeasureBarRight) {
  if (neume === MeasureBar.MeasureBarRight) {
    return t(($) => $.toolbar.common.measureBar, { ns: 'toolbar' });
  }

  return t(getFthoraLabelSelector(neume), { ns: 'model' });
}

function tooltip(neume: Fthora | MeasureBar.MeasureBarRight): AppTooltipValue {
  const label = translateNeumeDisplayName(neume);
  if (!isElectron()) {
    return label;
  }
  const mapping = props.neumeKeyboard.findMappingForNeume(neume);
  if (mapping) {
    return {
      label,
      shortcut: props.neumeKeyboard.generateTooltipKeys(mapping),
    };
  } else {
    return label;
  }
}
</script>

<!-- Add "scoped" attribute to limit CSS to this component only -->
<style scoped>
.btnMenuTempoLeft :deep(.chrome-button) {
  justify-content: right;
}

.btnMenuTempoAbove :deep(.chrome-button) {
  align-items: start;
}

.btnMenuTempoRight :deep(.chrome-button) {
  justify-content: left;
}

.martyria-note-option {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 0.4rem;
}

.martyria-note-glyph {
  display: inline-block;
  min-width: 1.25rem;
  flex: none;
  font-size: 16pt;
  line-height: 1;
  text-align: center;
}

.martyria-note-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
