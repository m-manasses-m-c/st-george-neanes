<script setup lang="ts">
import {
  PhArrowClockwise,
  PhArrowCounterClockwise,
  PhCaretDown,
  PhCheck,
  PhClipboardText,
  PhCopy,
  PhDotsThreeVertical,
  PhFile,
  PhFileAudio,
  PhFilePdf,
  PhFilePlus,
  PhFileVideo,
  PhFloppyDisk,
  PhFolderOpen,
  PhGear,
  PhHouse,
  PhInfo,
  PhList,
  PhMagnifyingGlass,
  PhMagnifyingGlassMinus,
  PhMagnifyingGlassPlus,
  PhPrinter,
  PhScissors,
  PhSelection,
  PhSelectionAll,
  PhX,
} from '@phosphor-icons/vue';

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { libraryAvailable, useLibraryHome } from '@/composables/useLibraryHome';
import { EventBus } from '@/eventBus';
import type {
  CloseWorkspacesArgs,
  FileMenuViewZoomArgs,
} from '@/ipc/ipcChannels';
import {
  CloseWorkspacesDisposition,
  IpcMainChannels,
  IpcRendererChannels,
} from '@/ipc/ipcChannels';

defineProps<{
  title: string;
  documents: { id: string; label: string }[];
  selectedId: string;
  canUndo: boolean;
  canRedo: boolean;
  reflow: boolean;
}>();

const emit = defineEmits<{
  (event: 'select-document', id: string): void;
  (event: 'update:reflow', enabled: boolean): void;
  (event: 'select-range'): void;
  (event: 'import-pdf'): void;
  (event: 'export-pdf'): void;
  (event: 'export-mp3'): void;
  (event: 'export-mp4'): void;
}>();

const libraryHome = useLibraryHome();

function send(channel: IpcMainChannels, args?: unknown) {
  EventBus.$emit(channel, args);
}

function zoom(args: FileMenuViewZoomArgs) {
  send(IpcMainChannels.FileMenuViewZoom, args);
}

function closeDocument() {
  send(IpcMainChannels.CloseWorkspaces, {
    disposition: CloseWorkspacesDisposition.SELF,
  } as CloseWorkspacesArgs);
}

function openScore() {
  EventBus.$emit(IpcRendererChannels.OpenScoreDialog);
}

const itemClass = 'min-h-11 gap-3 text-sm';
</script>

<template>
  <header class="phone-top-bar no-print" data-editor-shortcuts="ignore">
    <button
      v-if="libraryAvailable"
      type="button"
      class="phone-icon-button"
      :aria-label="$t(($) => $.toolbar.library.home, { ns: 'toolbar' })"
      @click="libraryHome.show()"
    >
      <PhHouse class="size-6" />
    </button>
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <button
          type="button"
          class="phone-icon-button"
          :aria-label="$t(($) => $.toolbar.phone.menu, { ns: 'toolbar' })"
        >
          <PhList class="size-6" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" class="w-64">
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuNewScore)"
        >
          <PhFilePlus />
          {{ $t(($) => $.menu.file.new, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem :class="itemClass" @select="openScore">
          <PhFolderOpen />
          {{ $t(($) => $.menu.file.open, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuSave)"
        >
          <PhFloppyDisk />
          {{ $t(($) => $.menu.file.save, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem :class="itemClass" @select="emit('import-pdf')">
          <PhFilePdf />
          {{ $t(($) => $.dialog.importPdf.title, { ns: 'dialog' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem :class="itemClass" @select="emit('export-mp3')">
          <PhFileAudio />
          {{ $t(($) => $.toolbar.mp3.export, { ns: 'toolbar' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem :class="itemClass" @select="emit('export-mp4')">
          <PhFileVideo />
          {{ $t(($) => $.toolbar.mp4.export, { ns: 'toolbar' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem :class="itemClass" @select="emit('export-pdf')">
          <PhPrinter />
          {{ $t(($) => $.menu.file.exportAsPdf, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuPageSetup)"
        >
          <PhFile />
          {{ $t(($) => $.menu.file.pageSetup, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuPreferences)"
        >
          <PhGear />
          {{ $t(($) => $.menu.edit.preferences, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.OpenAboutDialog)"
        >
          <PhInfo />
          {{ $t(($) => $.menu.help.about, { ns: 'menu' }) }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <button
          type="button"
          class="phone-title"
          :aria-label="$t(($) => $.toolbar.phone.documents, { ns: 'toolbar' })"
        >
          <span class="phone-title-text">{{ title }}</span>
          <PhCaretDown class="size-4 flex-none" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" class="w-72">
        <DropdownMenuLabel>
          {{ $t(($) => $.toolbar.phone.documents, { ns: 'toolbar' }) }}
        </DropdownMenuLabel>
        <DropdownMenuItem
          v-for="document in documents"
          :key="document.id"
          :class="itemClass"
          @select="emit('select-document', document.id)"
        >
          <PhCheck
            class="flex-none"
            :class="document.id === selectedId ? '' : 'invisible'"
          />
          <span class="truncate">{{ document.label }}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuNewScore)"
        >
          <PhFilePlus />
          {{ $t(($) => $.menu.file.new, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem :class="itemClass" @select="closeDocument">
          <PhX />
          {{ $t(($) => $.menu.file.close, { ns: 'menu' }) }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    <button
      type="button"
      class="phone-icon-button"
      :disabled="!canUndo"
      :aria-label="$t(($) => $.menu.edit.undo, { ns: 'menu' })"
      @click="send(IpcMainChannels.FileMenuUndo)"
    >
      <PhArrowCounterClockwise class="size-6" />
    </button>
    <button
      type="button"
      class="phone-icon-button"
      :disabled="!canRedo"
      :aria-label="$t(($) => $.menu.edit.redo, { ns: 'menu' })"
      @click="send(IpcMainChannels.FileMenuRedo)"
    >
      <PhArrowClockwise class="size-6" />
    </button>

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <button
          type="button"
          class="phone-icon-button"
          :aria-label="$t(($) => $.toolbar.phone.more, { ns: 'toolbar' })"
        >
          <PhDotsThreeVertical class="size-6" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-64">
        <DropdownMenuCheckboxItem
          class="min-h-11 text-sm"
          :model-value="reflow"
          @update:model-value="emit('update:reflow', $event === true)"
        >
          {{ $t(($) => $.toolbar.phone.reflow, { ns: 'toolbar' }) }}
        </DropdownMenuCheckboxItem>
        <DropdownMenuItem
          v-if="!reflow"
          :class="itemClass"
          @select="zoom({ type: 'fit', mode: 'page-width' })"
        >
          <PhFile />
          {{ $t(($) => $.menu.view.zoom.pageWidth, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="zoom({ type: 'zoom-in' })"
        >
          <PhMagnifyingGlassPlus />
          {{ $t(($) => $.menu.view.zoom.zoomIn, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="zoom({ type: 'zoom-out' })"
        >
          <PhMagnifyingGlassMinus />
          {{ $t(($) => $.menu.view.zoom.zoomOut, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem :class="itemClass" @select="emit('select-range')">
          <PhSelection />
          {{
            $t(($) => $.dialog.playbackSettings.selectRange, { ns: 'dialog' })
          }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuCut)"
        >
          <PhScissors />
          {{ $t(($) => $.menu.edit.cut, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuCopy)"
        >
          <PhCopy />
          {{ $t(($) => $.menu.edit.copy, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuPaste)"
        >
          <PhClipboardText />
          {{ $t(($) => $.menu.edit.paste, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuSelectAll)"
        >
          <PhSelectionAll />
          {{ $t(($) => $.menu.edit.selectAll, { ns: 'menu' }) }}
        </DropdownMenuItem>
        <DropdownMenuItem
          :class="itemClass"
          @select="send(IpcMainChannels.FileMenuFind)"
        >
          <PhMagnifyingGlass />
          {{ $t(($) => $.menu.edit.find, { ns: 'menu' }) }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </header>
</template>

<style scoped>
.phone-top-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
  min-height: 52px;
  padding: 4px 4px;
  background: var(--chrome-surface);
  border-bottom: 1px solid var(--chrome-separator);
}
.phone-title {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 44px;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  font-size: 1rem;
  font-weight: 500;
  border-radius: 8px;
}
.phone-title-text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-height: 1.2;
  text-align: start;
  overflow-wrap: anywhere;
}
.phone-icon-button {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 999px;
}
.phone-icon-button:disabled {
  opacity: 0.4;
}
.phone-title:active,
.phone-icon-button:active {
  background: var(--chrome-hover, rgb(0 0 0 / 8%));
}
/* Narrow phones: tighter buttons leave room for the title. */
@media (max-width: 400px) {
  .phone-title {
    padding: 0 6px;
    font-size: 0.875rem;
  }
  .phone-icon-button {
    width: 40px;
  }
}
@media (max-height: 520px) {
  .phone-top-bar {
    min-height: 44px;
    padding: 0 4px;
  }
}
</style>
