<template>
  <div class="main-toolbar chrome-toolbar">
    <div class="toolbar-left">
      <Toolbar
        class="quick-actions chrome-toolbar-row chrome-toolbar-row-fit"
        loop
      >
        <template v-if="libraryAvailable">
          <ToolbarButton
            class="chrome-button is-text"
            @click="libraryHome.show()"
            ><PhHouse />{{
              $t(($) => $.toolbar.library.home, { ns: 'toolbar' })
            }}</ToolbarButton
          >
          <ToolbarSeparator />
        </template>
        <ToolbarButton
          class="chrome-button is-text"
          :aria-pressed="neumesVisible"
          @click="$emit('toggle-neumes')"
          >{{
            $t(($) => $.menu.view.neumeSelector, { ns: 'menu' })
          }}</ToolbarButton
        >
        <ToolbarButton
          class="chrome-button is-text"
          :aria-pressed="lyricsVisible"
          @click="$emit('toggle-lyrics')"
          >{{ $t(($) => $.menu.view.lyrics, { ns: 'menu' }) }}</ToolbarButton
        >
        <ToolbarSeparator />
        <ToolbarButton
          class="chrome-button is-text"
          @click="$emit('import-pdf')"
          ><PhFilePdf />{{
            $t(($) => $.dialog.importPdf.title, { ns: 'dialog' })
          }}</ToolbarButton
        >
        <AppTooltip
          :tooltip="
            commandTooltip(
              $t(($) => $.menu.file.exportAsPdf, { ns: 'menu' }),
              'E',
            )
          "
        >
          <ToolbarButton
            class="chrome-button toolbar-icon"
            :aria-label="$t(($) => $.menu.file.exportAsPdf, { ns: 'menu' })"
            @click="$emit('export-pdf')"
            ><PhExport
          /></ToolbarButton>
        </AppTooltip>
        <AppTooltip
          :tooltip="$t(($) => $.toolbar.mp3.export, { ns: 'toolbar' })"
        >
          <ToolbarButton
            class="chrome-button toolbar-icon"
            :aria-label="$t(($) => $.toolbar.mp3.export, { ns: 'toolbar' })"
            @click="$emit('export-mp3')"
            ><PhFileAudio
          /></ToolbarButton>
        </AppTooltip>
        <AppTooltip
          :tooltip="$t(($) => $.toolbar.mp4.export, { ns: 'toolbar' })"
        >
          <ToolbarButton
            class="chrome-button toolbar-icon"
            :aria-label="$t(($) => $.toolbar.mp4.export, { ns: 'toolbar' })"
            @click="$emit('export-mp4')"
            ><PhFileVideo
          /></ToolbarButton>
        </AppTooltip>
      </Toolbar>
      <Toolbar class="row chrome-toolbar-row" loop>
        <div class="toolbar-leading-group">
          <div class="toolbar-leading-section">
            <AppTooltip
              :tooltip="
                commandTooltip(
                  $t(($) => $.menu.file.new, { ns: 'menu' }),
                  'N',
                  false,
                )
              "
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                @click="$emit('new-score')"
              >
                <PhFilePlus weight="duotone" />
              </ToolbarButton>
            </AppTooltip>
            <AppTooltip
              :tooltip="
                commandTooltip(
                  $t(($) => $.menu.file.open, { ns: 'menu' }),
                  'O',
                  false,
                )
              "
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                @click="$emit('open-score')"
              >
                <PhFolderOpen weight="duotone" />
              </ToolbarButton>
            </AppTooltip>
            <AppTooltip
              :tooltip="
                commandTooltip(
                  $t(($) => $.menu.file.save, { ns: 'menu' }),
                  'S',
                  false,
                )
              "
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                @click="$emit('save-score')"
              >
                <PhFloppyDisk weight="duotone" />
              </ToolbarButton>
            </AppTooltip>
            <AppTooltip
              :tooltip="
                commandTooltip(
                  $t(($) => $.menu.file.print, { ns: 'menu' }),
                  'P',
                  false,
                )
              "
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                @click="$emit('print-score')"
              >
                <PhPrinter weight="duotone" />
              </ToolbarButton>
            </AppTooltip>
          </div>
          <ToolbarSeparator class="toolbar-leading-separator" />
          <div class="toolbar-leading-section toolbar-leading-section-right">
            <AppTooltip
              :tooltip="
                commandTooltip(
                  $t(($) => $.menu.edit.cut, { ns: 'menu' }),
                  'X',
                  true,
                )
              "
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                @click="$emit('cut')"
              >
                <PhScissors weight="duotone" />
              </ToolbarButton>
            </AppTooltip>
            <AppTooltip
              :tooltip="
                commandTooltip(
                  $t(($) => $.menu.edit.copy, { ns: 'menu' }),
                  'C',
                  true,
                )
              "
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                @click="$emit('copy')"
              >
                <PhCopy weight="duotone" />
              </ToolbarButton>
            </AppTooltip>
            <AppTooltip
              :tooltip="
                commandTooltip(
                  $t(($) => $.menu.edit.paste, { ns: 'menu' }),
                  'V',
                  true,
                )
              "
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                @click="$emit('paste')"
              >
                <PhClipboardText weight="duotone" />
              </ToolbarButton>
            </AppTooltip>
          </div>
        </div>
        <div class="toolbar-aligned-group">
          <ToolbarSeparator />
          <AppTooltip
            :tooltip="
              commandTooltip(
                $t(($) => $.menu.edit.undo, { ns: 'menu' }),
                'Z',
                true,
              )
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              :disabled="!canUndo"
              @click="$emit('undo')"
            >
              <PhArrowCounterClockwise />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip :tooltip="$t(($) => $.menu.edit.redo, { ns: 'menu' })">
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              :disabled="!canRedo"
              @click="$emit('redo')"
            >
              <PhArrowClockwise />
            </ToolbarButton>
          </AppTooltip>
        </div>
        <div class="toolbar-primary-group toolbar-primary-group-zoom">
          <ToolbarSeparator />
          <AppTooltip
            :tooltip="
              $t(($) => $.toolbar.main.deleteSelectedElement, {
                ns: 'toolbar',
              })
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('delete-selected-element')"
            >
              <PhTrash class="delete-icon" weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
          <ToolbarSeparator />
          <div class="zoom-control">
            <DropdownMenu>
              <InputGroup class="w-full bg-background">
                <InputGroupInput
                  v-model="zoomText"
                  :aria-label="$t(($) => $.menu.view.zoom.root, { ns: 'menu' })"
                  @change="updateZoom(zoomText)"
                  @keydown.enter="onZoomInputEnter"
                  @keydown.escape="onZoomInputEscape"
                />
                <InputGroupAddon
                  align="inline-end"
                  class="h-full border-l border-input p-0 has-[>button]:mr-0"
                >
                  <DropdownMenuTrigger as-child>
                    <InputGroupButton
                      size="icon-sm"
                      class="h-full border-0"
                      :aria-label="
                        $t(($) => $.menu.view.zoom.root, { ns: 'menu' })
                      "
                    >
                      <PhCaretDown />
                    </InputGroupButton>
                  </DropdownMenuTrigger>
                </InputGroupAddon>
              </InputGroup>
              <DropdownMenuContent align="end" class="w-32 min-w-32">
                <DropdownMenuCheckboxItem
                  v-for="option in zoomFitOptions"
                  :key="option.mode"
                  :model-value="zoomFitMode === option.mode"
                  @select="selectZoomFitMode(option.mode)"
                >
                  {{ option.label }}
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  v-for="option in zoomOptions"
                  :key="option"
                  :model-value="zoomLevelIsSelected(option)"
                  @select="selectZoomLevel(option)"
                >
                  {{ formatZoomPercent(option) }}
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div class="toolbar-zoom-adjacent-actions">
          <ToolbarSeparator />
          <AppTooltip
            :tooltip="$t(($) => $.menu.file.pageSetup, { ns: 'menu' })"
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('open-page-setup')"
            >
              <PhScroll weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip :tooltip="$t(($) => $.menu.edit.find, { ns: 'menu' })">
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('find')"
            >
              <PhMagnifyingGlass weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
        </div>
      </Toolbar>
      <Toolbar class="row chrome-toolbar-row" loop>
        <div class="toolbar-leading-group">
          <div class="toolbar-leading-section">
            <ToolbarToggleGroup
              type="single"
              :model-value="entryMode"
              @update:model-value="onEntryModeChanged"
            >
              <ToolbarToggleItem
                class="chrome-button is-text"
                :value="EntryMode.Auto"
              >
                {{ $t(($) => $.toolbar.main.auto, { ns: 'toolbar' }) }}
              </ToolbarToggleItem>
              <ToolbarToggleItem
                class="chrome-button is-text"
                :value="EntryMode.Insert"
              >
                {{ $t(($) => $.toolbar.main.insert, { ns: 'toolbar' }) }}
              </ToolbarToggleItem>
              <ToolbarToggleItem
                class="chrome-button is-text"
                :value="EntryMode.Edit"
              >
                {{ $t(($) => $.toolbar.main.single, { ns: 'toolbar' }) }}
              </ToolbarToggleItem>
            </ToolbarToggleGroup>
          </div>
          <ToolbarSeparator class="toolbar-leading-separator" />
          <div class="toolbar-leading-section toolbar-leading-section-right">
            <AppTooltip :tooltip="martyriaTooltip">
              <ToolbarButton
                variant="secondary"
                class="chrome-button"
                @click="$emit('add-auto-martyria')"
              >
                <NeumeIcon name="martyria" />
              </ToolbarButton>
            </AppTooltip>
            <ButtonWithMenu
              direction="down"
              :options="tempoOptions"
              :tooltip="tempoTooltip"
              img-size="28px"
              @select="$emit('add-tempo', $event)"
            />
          </div>
        </div>
        <div class="toolbar-aligned-group">
          <ToolbarSeparator />
          <AppTooltip
            :tooltip="$t(($) => $.menu.insert.alternateLine, { ns: 'menu' })"
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('add-alternate-line')"
            >
              <PhPencilLine weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="$t(($) => $.menu.insert.annotation, { ns: 'menu' })"
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('add-annotation')"
            >
              <PhNotePencil weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
        </div>
        <div class="toolbar-primary-group">
          <ToolbarSeparator />
          <AppTooltip
            :tooltip="
              $t(($) => $.toolbar.main.insertDropCapBefore, { ns: 'toolbar' })
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('add-drop-cap')"
            >
              <PhArticleNyTimes weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="
              $t(($) => $.toolbar.main.insertTextBox, { ns: 'toolbar' })
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('add-text-box')"
            >
              <PhTextbox weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="
              $t(($) => $.toolbar.main.insertTextBoxRich, { ns: 'toolbar' })
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('add-text-box-rich')"
            >
              <PhTextbox class="rich-text-box-icon" weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="
              $t(($) => $.toolbar.main.insertInitialMartyria, { ns: 'toolbar' })
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('add-mode-key')"
            >
              <span
                class="inline-grid size-6 place-items-center font-['Source_Serif'] text-[17px] leading-none text-destructive"
                aria-hidden="true"
              >
                Ηχ
              </span>
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="$t(($) => $.toolbar.main.insertImage, { ns: 'toolbar' })"
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('add-image')"
            >
              <PhImageSquare weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
        </div>
        <div class="toolbar-rest">
          <ToolbarSeparator />
          <AppTooltip
            :tooltip="
              $t(
                ($) =>
                  $.toolbar.main.insertOrRemoveLineBreakAfterSelectedElement,
                {
                  ns: 'toolbar',
                },
              )
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('toggle-line-break', null)"
            >
              <PhParagraph weight="duotone" />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="
              $t(
                ($) =>
                  $.toolbar.main
                    .insertOrRemoveCenteredLineBreakAfterSelectedElement,
                {
                  ns: 'toolbar',
                },
              )
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              @click="$emit('toggle-line-break', LineBreakType.Center)"
            >
              <svg viewBox="0 0 24 24">
                <PhParagraph
                  size="24"
                  weight="duotone"
                  transform="matrix(0.75 0 0 1 -2 0)"
                />
                <PhTextAlignCenter size="12" x="12" y="12" />
              </svg>
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="
              $t(
                ($) =>
                  $.toolbar.main.insertOrRemovePageBreakAfterSelectedElement,
                {
                  ns: 'toolbar',
                },
              )
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              :disabled="!canInsertPageBreak"
              @click="$emit('toggle-page-break')"
            >
              <PhFile />
            </ToolbarButton>
          </AppTooltip>
        </div>
      </Toolbar>
    </div>
    <Toolbar
      class="toolbar-playback-section chrome-toolbar-row chrome-toolbar-row-fit"
      loop
    >
      <div class="toolbar-playback-controls">
        <div class="audio-container">
          <AppTooltip
            :tooltip="{
              label: playLabel,
              shortcut: [
                $t(($) => $.dialog.playbackSettings.spaceKey, { ns: 'dialog' }),
              ],
            }"
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon play"
              :aria-label="playLabel"
              @click="$emit('play-audio')"
            >
              <PhPause v-if="audioState === AudioState.Playing" weight="fill" />
              <PhPlay v-else weight="fill" />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="
              $t(($) => $.dialog.playbackSettings.stop, { ns: 'dialog' })
            "
          >
            <ToolbarButton
              class="chrome-button toolbar-icon"
              :disabled="audioState === AudioState.Stopped"
              :aria-label="
                $t(($) => $.dialog.playbackSettings.stop, { ns: 'dialog' })
              "
              @click="$emit('stop-audio')"
              ><PhStop weight="fill"
            /></ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="
              $t(($) => $.dialog.playbackSettings.root, { ns: 'dialog' })
            "
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button toolbar-icon"
              :aria-label="
                $t(($) => $.dialog.playbackSettings.root, { ns: 'dialog' })
              "
              @click="$emit('open-playback-settings')"
            >
              <PhGearFine /> </ToolbarButton
          ></AppTooltip>
          <ToolbarSeparator />

          <template v-if="practiceUnits.length">
            <AppTooltip :tooltip="pickerLabel">
              <select
                :aria-label="pickerLabel"
                class="max-w-44 min-h-9 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground"
                :value="currentUnit?.start ?? ''"
                @keydown.stop
                @change="pickExercise"
              >
                <option disabled value="">{{ pickerLabel }}</option>
                <option
                  v-for="unit in practiceUnits"
                  :key="unit.start"
                  :value="unit.start"
                >
                  {{ practiceTitle(unit.title) }}
                </option>
              </select>
            </AppTooltip>
            <AppTooltip
              :tooltip="{
                label: exerciseLabel,
                shortcut: ['Alt', 'Shift', 'E'],
              }"
            >
              <ToolbarButton
                variant="secondary"
                class="chrome-button toolbar-icon"
                :aria-label="exerciseLabel"
                :disabled="!currentUnit"
                @click="$emit('play-exercise')"
              >
                <PhPlayCircle />
              </ToolbarButton>
            </AppTooltip>
          </template>
          <Label
            v-if="touch && !canPlaySelection"
            class="mx-2 flex items-center gap-2 py-2 whitespace-nowrap"
          >
            <Switch v-model="pickingRangeEnd" :disabled="!canStartRange" />
            {{
              pickingRangeEnd
                ? $t(($) => $.dialog.playbackSettings.tapLastNote, {
                    ns: 'dialog',
                  })
                : $t(($) => $.dialog.playbackSettings.selectRange, {
                    ns: 'dialog',
                  })
            }}
          </Label>
          <AppTooltip
            v-else
            :tooltip="{
              label: selectionLabel,
              shortcut: ['Alt', 'Shift', 'S'],
            }"
          >
            <ToolbarButton
              variant="secondary"
              class="chrome-button"
              :class="touch ? 'is-text' : 'toolbar-icon'"
              :aria-label="selectionLabel"
              :disabled="!canPlaySelection"
              @click="$emit('play-selection')"
            >
              <span v-if="touch">{{ selectionLabel }}</span>
              <PhSelection v-else />
            </ToolbarButton>
          </AppTooltip>
          <AppTooltip
            :tooltip="{ label: loopLabel, shortcut: ['Alt', 'Shift', 'L'] }"
          >
            <Label class="mx-2 flex cursor-pointer items-center gap-2 py-2">
              <Switch v-model="practiceLoop" :aria-label="loopLabel" />
              {{ loopLabel }}
            </Label>
          </AppTooltip>
          <ToolbarSeparator />
          <PlaybackModeSelect
            :model-value="audioOptions.mode"
            @update:model-value="$emit('update:mode', $event)"
          />
          <PlaybackInstrumentSelect
            :model-value="audioOptions.instrument"
            @update:model-value="$emit('update:instrument', $event)"
          />
          <span class="playback-time">{{ playbackTimeDisplay }}</span>
          <ToolbarSeparator />
          <span class="label-bpm"
            >{{ $t(($) => $.toolbar.common.bpm, { ns: 'toolbar' }) }} =
            {{ playbackBpmDisplay }}</span
          >

          <ToolbarSeparator />
          <Label for="audio-speed-slider" class="mr-2">{{
            $t(($) => $.toolbar.main.speed, { ns: 'toolbar' })
          }}</Label>
          <Slider
            id="audio-speed-slider"
            class="m-0.5 w-16"
            :min="0.1"
            :max="3"
            :step="0.05"
            :disabled="audioState === AudioState.Playing"
            :model-value="[audioOptions.speed]"
            @update:model-value="onAudioOptionsSpeedChanged"
          />
          <InputUnit
            id="audio-speed-input"
            unit="percent"
            :min="10"
            :max="300"
            :step="1"
            :format-options="fraction0FormatOptions"
            :model-value="audioOptions.speed"
            :disabled="audioState === AudioState.Playing"
            @update:model-value="$emit('update:audioOptionsSpeed', $event)"
          />
          <span>%</span>
        </div>
      </div>
    </Toolbar>
  </div>
</template>

<script setup lang="ts">
import {
  PhArrowClockwise,
  PhArrowCounterClockwise,
  PhArticleNyTimes,
  PhCaretDown,
  PhClipboardText,
  PhCopy,
  PhExport,
  PhFile,
  PhFileAudio,
  PhFilePdf,
  PhFilePlus,
  PhFileVideo,
  PhFloppyDisk,
  PhFolderOpen,
  PhGearFine,
  PhHouse,
  PhImageSquare,
  PhMagnifyingGlass,
  PhNotePencil,
  PhParagraph,
  PhPause,
  PhPencilLine,
  PhPlay,
  PhPlayCircle,
  PhPrinter,
  PhScissors,
  PhScroll,
  PhSelection,
  PhStop,
  PhTextAlignCenter,
  PhTextbox,
  PhTrash,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import type { AcceptableValue } from 'reka-ui';
import type { PropType } from 'vue';
import { computed, nextTick, ref, watch } from 'vue';

import type { AppTooltipValue } from '@/components/AppTooltip.types';
import AppTooltip from '@/components/AppTooltip.vue';
import InputUnit from '@/components/InputUnit.vue';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
  ToolbarToggleGroup,
  ToolbarToggleItem,
} from '@/components/ui/toolbar';
import { useEditorServices } from '@/composables/useEditorServices';
import { libraryAvailable, useLibraryHome } from '@/composables/useLibraryHome';
import { usePracticeTitle } from '@/composables/usePracticeTitle';
import { LineBreakType } from '@/models/Element';
import { EntryMode } from '@/models/EntryMode';
import { TempoSign } from '@/models/Neumes';
import {
  formatZoomPercent,
  ZOOM_LEVELS,
  type ZoomFitMode,
} from '@/models/Workspace';
import { AudioState } from '@/services/audio/AudioService';
import type { PlaybackOptions } from '@/services/audio/PlaybackService';
import type { PracticeUnit } from '@/services/audio/Practice';
import type { NeumeKeyboard } from '@/services/NeumeKeyboard';
import { isElectron } from '@/utils/isElectron';
import { fraction0FormatOptions } from '@/utils/numberFormatOptions';

import type { ButtonWithMenuOption } from './ButtonWithMenu.types';
import ButtonWithMenu from './ButtonWithMenu.vue';
import NeumeIcon from './NeumeIcon.vue';
import PlaybackInstrumentSelect from './PlaybackInstrumentSelect.vue';
import PlaybackModeSelect from './PlaybackModeSelect.vue';

const tempoOptions: ButtonWithMenuOption[] = [
  {
    neume: TempoSign.VerySlow,
    icon: 'agogi-poli-argi',
  },
  {
    neume: TempoSign.Slower,
    icon: 'agogi-argoteri',
  },
  {
    neume: TempoSign.Slow,
    icon: 'agogi-argi',
  },
  {
    neume: TempoSign.Moderate,
    icon: 'agogi-metria',
  },
  {
    neume: TempoSign.Medium,
    icon: 'agogi-mesi',
  },
  {
    neume: TempoSign.Quick,
    icon: 'agogi-gorgi',
  },
  {
    neume: TempoSign.Quicker,
    icon: 'agogi-gorgoteri',
  },
  {
    neume: TempoSign.VeryQuick,
    icon: 'agogi-poli-gorgi',
  },
];

const libraryHome = useLibraryHome();
const props = defineProps({
  practiceUnits: { type: Array as PropType<PracticeUnit[]>, required: true },
  currentUnit: { type: Object as PropType<PracticeUnit>, default: undefined },
  canPlaySelection: Boolean,
  canStartRange: Boolean,
  neumesVisible: Boolean,
  lyricsVisible: Boolean,
  canInsertPageBreak: {
    type: Boolean,
    default: true,
  },
  entryMode: {
    type: String as PropType<EntryMode>,
    required: true,
  },
  audioState: {
    type: String as PropType<AudioState>,
    required: true,
  },
  audioOptions: {
    type: Object as PropType<PlaybackOptions>,
    required: true,
  },
  neumeKeyboard: {
    type: Object as PropType<NeumeKeyboard>,
    required: true,
  },
  zoom: {
    type: Number,
    required: true,
  },
  zoomFitMode: {
    type: String as PropType<ZoomFitMode | null>,
    default: null,
  },
  playbackTime: {
    type: Number,
    required: true,
  },
  playbackBpm: {
    type: Number,
    required: true,
  },
  canUndo: {
    type: Boolean,
    required: true,
  },
  canRedo: {
    type: Boolean,
    required: true,
  },
});

const emit = defineEmits([
  'add-alternate-line',
  'add-annotation',
  'add-auto-martyria',
  'add-drop-cap',
  'add-image',
  'add-mode-key',
  'add-tempo',
  'add-text-box',
  'add-text-box-rich',
  'copy',
  'cut',
  'delete-selected-element',
  'find',
  'new-score',
  'open-score',
  'open-page-setup',
  'open-playback-settings',
  'paste',
  'play-audio',
  'play-exercise',
  'play-selection',
  'pick-exercise',
  'stop-audio',
  'import-pdf',
  'export-pdf',
  'export-mp3',
  'export-mp4',
  'toggle-neumes',
  'toggle-lyrics',
  'print-score',
  'redo',
  'save-score',
  'toggle-line-break',
  'toggle-page-break',
  'undo',
  'update:mode',
  'update:instrument',
  'update:audioOptionsSpeed',
  'update:entryMode',
  'update:zoom',
  'update:zoomFitMode',
]);

const { t } = useTranslation();
const touch =
  !!window.AndroidDocuments || window.matchMedia('(pointer: coarse)').matches;
const pickingRangeEnd = defineModel<boolean>('pickingRangeEnd', {
  required: true,
});
const practiceLoop = defineModel<boolean>('practiceLoop', { required: true });
const exerciseLabel = computed(() =>
  t(($) => $.dialog.playbackSettings.playExercise, { ns: 'dialog' }),
);
const selectionLabel = computed(() =>
  t(($) => $.dialog.playbackSettings.playSelection, { ns: 'dialog' }),
);
const loopLabel = computed(() =>
  t(($) => $.dialog.playbackSettings.practiceLoop, { ns: 'dialog' }),
);
const pickerLabel = computed(() =>
  t(($) => $.dialog.playbackSettings.pickExercise, { ns: 'dialog' }),
);
const practiceTitle = usePracticeTitle();
function pickExercise(event: Event) {
  const select = event.target as HTMLSelectElement;
  emit('pick-exercise', props.practiceUnits[select.selectedIndex - 1]);
  select.blur();
}
const { platformService } = useEditorServices();
const playLabel = computed(() =>
  props.audioState === AudioState.Playing
    ? t(($) => $.dialog.playbackSettings.pause, { ns: 'dialog' })
    : t(($) => $.dialog.playbackSettings.play, { ns: 'dialog' }),
);
function commandTooltip(label: string, key: string, web = false) {
  return {
    label,
    shortcut:
      isElectron() || web
        ? [
            platformService.isMac
              ? '⌘'
              : t(($) => $.dialog.playbackSettings.controlKey, {
                  ns: 'dialog',
                }),
            key,
          ]
        : [],
  };
}
const ZOOM_COMPARISON_EPSILON = 0.000001;
const zoomOptions = ZOOM_LEVELS;
const zoomText = ref('');

const zoomFitOptions = computed<{ mode: ZoomFitMode; label: string }[]>(() => [
  {
    mode: 'page-width',
    label: t(($) => $.toolbar.main.pageWidth, { ns: 'toolbar' }),
  },
  {
    mode: 'text-width',
    label: t(($) => $.toolbar.main.textWidth, { ns: 'toolbar' }),
  },
  {
    mode: 'whole-page',
    label: t(($) => $.toolbar.main.wholePage, { ns: 'toolbar' }),
  },
]);

const zoomDisplay = computed(() => formatZoomPercent(props.zoom));

// Keep the editable zoom field in sync with the canonical zoom display
// whenever the zoom changes (e.g. via the zoom menu or external controls).
watch(zoomDisplay, (value) => (zoomText.value = value), { immediate: true });

const playbackTimeDisplay = computed(() => {
  // Round to the nearest tenth to eliminate floating point errors
  // E.g. 4.999999... should give 0:00:05:0, instead of 0:00:04:0
  const roundedTime = Math.round(props.playbackTime * 10) / 10;

  const hours = Math.floor(roundedTime / 3600);
  const minutes = Math.floor((roundedTime % 3600) / 60);
  const seconds = Math.floor(roundedTime % 60);
  const tenths = roundedTime.toFixed(1).split('.')[1];

  return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}:${tenths}`;
});

const playbackBpmDisplay = computed(() => props.playbackBpm.toFixed(0));

function onEntryModeChanged(value: AcceptableValue | AcceptableValue[]) {
  if (isEntryMode(value)) {
    emit('update:entryMode', value);
  }
}

function isEntryMode(
  value: AcceptableValue | AcceptableValue[],
): value is EntryMode {
  return (
    typeof value === 'string' &&
    Object.values(EntryMode).includes(value as EntryMode)
  );
}

function onAudioOptionsSpeedChanged(value: number[] | undefined) {
  emit('update:audioOptionsSpeed', value?.[0] ?? 0.1);
}

function onZoomInputEnter(event: KeyboardEvent) {
  if (event.isComposing) {
    return;
  }

  event.preventDefault();
  if (isCurrentZoomDisplay(zoomText.value)) {
    resetZoomInput();
    return;
  }

  updateZoom(zoomText.value);
}

function onZoomInputEscape(event: KeyboardEvent) {
  if (event.isComposing) {
    return;
  }

  resetZoomInput();
}

const martyriaTooltip = computed((): AppTooltipValue => ({
  label: t(($) => $.toolbar.main.martyria, { ns: 'toolbar' }),
  shortcut: isElectron()
    ? props.neumeKeyboard.getMartyriaKeyTooltipKeys()
    : undefined,
}));

const tempoTooltip = computed((): AppTooltipValue => ({
  label: t(($) => $.toolbar.common.tempoSign, { ns: 'toolbar' }),
  shortcut: isElectron()
    ? props.neumeKeyboard.generateTooltipKeys(
        props.neumeKeyboard.findMappingForNeume(TempoSign.VerySlow)!,
      )
    : undefined,
}));

function updateZoom(value: string) {
  const zoomFitMode = getZoomFitModeFromValue(value);

  if (zoomFitMode != null) {
    selectZoomFitMode(zoomFitMode);
    return;
  }

  let valueAsNumber = parseFloat(value);

  if (Number.isNaN(valueAsNumber)) {
    valueAsNumber = 100;
  }

  emit('update:zoom', valueAsNumber / 100);

  resetZoomInput();
}

function selectZoomFitMode(mode: ZoomFitMode) {
  emit('update:zoomFitMode', mode);
  resetZoomInput();
}

function selectZoomLevel(zoom: number) {
  emit('update:zoom', zoom);
  resetZoomInput();
}

function zoomLevelIsSelected(zoom: number) {
  return (
    props.zoomFitMode == null &&
    Math.abs(props.zoom - zoom) <= ZOOM_COMPARISON_EPSILON
  );
}

function getZoomFitModeFromValue(value: string): ZoomFitMode | null {
  const normalizedValue = value.trim().toLowerCase();
  const normalizedModeValue = normalizedValue.replace(/\s+/g, '-');

  const option = zoomFitOptions.value.find(
    (option) =>
      option.mode === normalizedModeValue ||
      option.label.trim().toLowerCase() === normalizedValue,
  );

  return option?.mode ?? null;
}

function isCurrentZoomDisplay(value: string) {
  return value.trim() === zoomDisplay.value.trim();
}

function resetZoomInput() {
  // Restore the canonical display after a commit. The watcher already handles
  // the case where the zoom actually changed; this covers the case where it
  // didn't (e.g. invalid input), where the watcher wouldn't fire.
  nextTick(() => {
    zoomText.value = zoomDisplay.value;
  });
}
</script>

<!-- Add "scoped" attribute to limit CSS to this component only -->
<style scoped>
.main-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;

  --toolbar-left-min-width: 42rem;
}

.chrome-button.play {
  background: var(--primary);
  color: var(--primary-foreground);
}
.quick-actions {
  gap: 4px;
  grid-column: 1/-1;
  grid-row: 2;
}
.quick-actions .is-text,
.audio-container .is-text {
  width: auto;
  padding-inline: 0.5rem;
}
.toolbar-left {
  display: grid;
  flex: 0 1 var(--toolbar-left-min-width);
  grid-template-columns: max-content max-content max-content minmax(0, 1fr);
  row-gap: 3px;
  max-width: 100%;
  min-width: min(100%, var(--toolbar-left-min-width));
}

.row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
}

.toolbar-leading-group,
.toolbar-aligned-group,
.toolbar-primary-group,
.toolbar-rest,
.toolbar-zoom-adjacent-actions,
.toolbar-playback-controls,
.toolbar-playback-section {
  align-items: center;
}

.toolbar-leading-group {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) max-content;
}

.toolbar-leading-section {
  display: flex;
  align-items: center;
}

.toolbar-leading-section-right {
  justify-self: end;
}

.toolbar-leading-separator {
  justify-self: center;
}

.toolbar-aligned-group,
.toolbar-primary-group,
.toolbar-rest,
.toolbar-zoom-adjacent-actions,
.toolbar-playback-controls,
.toolbar-playback-section {
  display: flex;
}

.toolbar-leading-group,
.toolbar-aligned-group,
.toolbar-primary-group,
.toolbar-zoom-adjacent-actions,
.toolbar-playback-controls,
.toolbar-playback-section {
  flex-wrap: nowrap;
}

.toolbar-primary-group {
  min-width: 0;
  justify-self: stretch;
}

.zoom-control {
  min-width: 0;
  width: 0;
  flex: 1 1 0;
}

.toolbar-playback-section {
  flex: 0 1 auto;
  max-width: 100%;
  min-width: 0;
}

.toolbar-rest {
  justify-self: start;
  min-width: max-content;
  flex-wrap: nowrap;
}

.main-toolbar :deep(.chrome-button:not(.is-text)) {
  font-size: inherit;
}

.toolbar-icon > :is(img, svg, .neume-icon) {
  height: 24px;
  max-width: none;
  width: 24px;
}

.delete-icon,
.rich-text-box-icon {
  color: var(--destructive);
}

.audio-container {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  max-width: 100%;
}

.playback-time {
  width: 5rem;
}

.label-bpm {
  width: 5.5rem;
}
.audio-container {
  gap: 4px;
}
@media (max-width: 800px) {
  .toolbar-left,
  .row {
    display: flex;
    flex-wrap: wrap;
    min-width: 0;
    flex-basis: 100%;
  }
  .toolbar-rest,
  .toolbar-primary-group,
  .toolbar-aligned-group {
    flex-wrap: wrap;
    min-width: 0;
  }
  .zoom-control {
    min-width: 7rem;
  }
}
@media (pointer: coarse) {
  .main-toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
    flex: none;
  }
  .toolbar-left,
  .toolbar-playback-section {
    overflow-x: auto;
    scrollbar-width: thin;
    width: 100%;
    min-width: 0;
  }
  .row,
  .toolbar-primary-group,
  .toolbar-aligned-group,
  .toolbar-rest,
  .quick-actions,
  .audio-container {
    display: flex;
    flex-wrap: nowrap;
    min-width: max-content;
    flex: none;
  }
  .toolbar-left {
    order: 2;
    display: flex;
    flex-wrap: nowrap;
    max-width: 100%;
  }
  .toolbar-playback-section {
    order: 1;
  }
  .quick-actions {
    order: -1;
  }
  /* Rows that scroll sideways fade at the edge, so it shows there is more. */
  .toolbar-left {
    padding-inline-end: 24px;
    mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
  }
  /* Phones in portrait: every playback control stays in view on wrapped
     lines instead of scrolling off the edge. */
  @media (max-width: 700px) and (min-height: 521px) {
    .toolbar-playback-section {
      overflow-x: visible;
    }
    .toolbar-playback-controls,
    .audio-container {
      flex-wrap: wrap;
      min-width: 0;
      width: 100%;
    }
  }
  @media (max-height: 520px) {
    .main-toolbar {
      display: flex;
      flex-wrap: nowrap;
      overflow-x: auto;
      padding-inline-end: 24px;
      mask-image: linear-gradient(
        to right,
        #000 calc(100% - 24px),
        transparent
      );
    }
    .toolbar-left {
      mask-image: none;
      padding-inline-end: 0;
    }
    .toolbar-playback-section,
    .toolbar-left {
      min-width: max-content;
      overflow: visible;
    }
  }
  .toolbar-leading-group {
    display: flex;
  }
  .zoom-control {
    min-width: 8rem;
  }
}
</style>
