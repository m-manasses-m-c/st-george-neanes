<script setup lang="ts">
import {
  PhArrowsOut,
  PhArrowsOutLineHorizontal,
  PhClipboardText,
  PhCopy,
  PhFile,
  PhFileAudio,
  PhFilePdf,
  PhFilePlus,
  PhFileVideo,
  PhFloppyDisk,
  PhFolderOpen,
  PhGear,
  PhInfo,
  PhMagnifyingGlass,
  PhMagnifyingGlassMinus,
  PhMagnifyingGlassPlus,
  PhMusicNotes,
  PhPrinter,
  PhScissors,
  PhSelection,
  PhSelectionAll,
  PhSpeakerHigh,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import type { Component } from 'vue';
import { computed } from 'vue';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { EventBus } from '@/eventBus';
import type { FileMenuViewZoomArgs } from '@/ipc/ipcChannels';
import { IpcMainChannels, IpcRendererChannels } from '@/ipc/ipcChannels';

import type { PhoneMenuAction } from './phoneTab';

const props = defineProps<{ editing: boolean; reflow: boolean }>();
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{
  (event: 'action', action: PhoneMenuAction): void;
  (event: 'update:reflow', enabled: boolean): void;
}>();

interface MenuItem {
  icon: Component;
  label: string;
  pressed?: boolean;
  run: () => void;
}

const { t } = useTranslation();

const send = (channel: IpcMainChannels) => () => EventBus.$emit(channel);
const act = (action: PhoneMenuAction) => () => emit('action', action);
const zoom = (args: FileMenuViewZoomArgs) => () =>
  EventBus.$emit(IpcMainChannels.FileMenuViewZoom, args);
// The desktop menus end these names with "...", which only means that a
// window opens.
const short = (label: string) => label.replace(/\u2026$/, '');

const groups = computed<{ title: string; items: MenuItem[] }[]>(() => [
  {
    title: t(($) => $.menu.file.root, { ns: 'menu' }),
    items: [
      {
        icon: PhFilePlus,
        label: t(($) => $.menu.file.new, { ns: 'menu' }),
        run: send(IpcMainChannels.FileMenuNewScore),
      },
      {
        icon: PhFolderOpen,
        label: short(t(($) => $.menu.file.open, { ns: 'menu' })),
        run: () => EventBus.$emit(IpcRendererChannels.OpenScoreDialog),
      },
      {
        icon: PhFloppyDisk,
        label: t(($) => $.menu.file.save, { ns: 'menu' }),
        run: send(IpcMainChannels.FileMenuSave),
      },
      {
        icon: PhFilePdf,
        label: t(($) => $.dialog.importPdf.title, { ns: 'dialog' }),
        run: act('import-pdf'),
      },
      {
        icon: PhPrinter,
        label: short(t(($) => $.menu.file.print, { ns: 'menu' })),
        run: act('print'),
      },
    ],
  },
  {
    title: t(($) => $.toolbar.phone.share, { ns: 'toolbar' }),
    items: [
      {
        icon: PhMusicNotes,
        label: t(($) => $.toolbar.phone.score, { ns: 'toolbar' }),
        run: act('share-score'),
      },
      {
        icon: PhFilePdf,
        label: t(($) => $.toolbar.phone.pdf, { ns: 'toolbar' }),
        run: act('share-pdf'),
      },
      {
        icon: PhFileAudio,
        label: t(($) => $.toolbar.phone.sound, { ns: 'toolbar' }),
        run: act('share-mp3'),
      },
      {
        icon: PhFileVideo,
        label: t(($) => $.toolbar.phone.video, { ns: 'toolbar' }),
        run: act('share-mp4'),
      },
    ],
  },
  {
    title: t(($) => $.menu.view.root, { ns: 'menu' }),
    items: [
      {
        icon: PhArrowsOut,
        label: t(($) => $.toolbar.phone.fullScreen, { ns: 'toolbar' }),
        run: act('full-screen'),
      },
      {
        icon: PhArrowsOutLineHorizontal,
        label: t(($) => $.toolbar.phone.reflow, { ns: 'toolbar' }),
        pressed: props.reflow,
        run: () => emit('update:reflow', !props.reflow),
      },
      ...(props.reflow
        ? []
        : [
            {
              icon: PhFile,
              label: t(($) => $.menu.view.zoom.pageWidth, { ns: 'menu' }),
              run: zoom({ type: 'fit', mode: 'page-width' }),
            },
          ]),
      {
        icon: PhMagnifyingGlassPlus,
        label: t(($) => $.menu.view.zoom.zoomIn, { ns: 'menu' }),
        run: zoom({ type: 'zoom-in' }),
      },
      {
        icon: PhMagnifyingGlassMinus,
        label: t(($) => $.menu.view.zoom.zoomOut, { ns: 'menu' }),
        run: zoom({ type: 'zoom-out' }),
      },
    ],
  },
  ...(props.editing
    ? [
        {
          title: t(($) => $.menu.edit.root, { ns: 'menu' }),
          items: [
            {
              icon: PhSelection,
              label: t(($) => $.dialog.playbackSettings.selectRange, {
                ns: 'dialog',
              }),
              run: act('select-range'),
            },
            {
              icon: PhSelectionAll,
              label: t(($) => $.menu.edit.selectAll, { ns: 'menu' }),
              run: send(IpcMainChannels.FileMenuSelectAll),
            },
            {
              icon: PhScissors,
              label: t(($) => $.menu.edit.cut, { ns: 'menu' }),
              run: send(IpcMainChannels.FileMenuCut),
            },
            {
              icon: PhCopy,
              label: t(($) => $.menu.edit.copy, { ns: 'menu' }),
              run: send(IpcMainChannels.FileMenuCopy),
            },
            {
              icon: PhClipboardText,
              label: t(($) => $.menu.edit.paste, { ns: 'menu' }),
              run: send(IpcMainChannels.FileMenuPaste),
            },
            {
              icon: PhMagnifyingGlass,
              label: t(($) => $.menu.edit.find, { ns: 'menu' }),
              run: send(IpcMainChannels.FileMenuFind),
            },
          ],
        },
      ]
    : []),
  {
    title: t(($) => $.toolbar.phone.settings, { ns: 'toolbar' }),
    items: [
      {
        icon: PhSpeakerHigh,
        label: t(($) => $.dialog.playbackSettings.root, { ns: 'dialog' }),
        run: act('playback-settings'),
      },
      {
        icon: PhFile,
        label: short(t(($) => $.menu.file.pageSetup, { ns: 'menu' })),
        run: send(IpcMainChannels.FileMenuPageSetup),
      },
      {
        icon: PhGear,
        label: t(($) => $.menu.edit.preferences, { ns: 'menu' }),
        run: send(IpcMainChannels.FileMenuPreferences),
      },
      {
        icon: PhInfo,
        label: t(($) => $.menu.help.about, { ns: 'menu' }),
        run: send(IpcMainChannels.OpenAboutDialog),
      },
    ],
  },
]);

// The menu closes first, so it cannot take the focus back from a window or
// a file picker the item opens.
function run(item: MenuItem) {
  open.value = false;
  item.run();
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      side="bottom"
      class="phone-sheet-content"
      :aria-describedby="undefined"
    >
      <SheetHeader class="pb-0">
        <SheetTitle class="text-base">
          {{ $t(($) => $.toolbar.phone.menu, { ns: 'toolbar' }) }}
        </SheetTitle>
      </SheetHeader>
      <div class="menu">
        <section v-for="group in groups" :key="group.title">
          <h3>{{ group.title }}</h3>
          <div class="items">
            <button
              v-for="item in group.items"
              :key="item.label"
              type="button"
              :aria-pressed="item.pressed"
              @click="run(item)"
            >
              <component :is="item.icon" class="size-6 flex-none" />
              <span>{{ item.label }}</span>
            </button>
          </div>
        </section>
      </div>
    </SheetContent>
  </Sheet>
</template>

<style scoped>
.menu {
  min-height: 0;
  padding: 0 12px 16px;
  overflow-y: auto;
}
h3 {
  padding: 10px 4px 2px;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--primary);
}
.items {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
  gap: 4px;
}
.items button {
  display: flex;
  min-width: 0;
  min-height: 64px;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 2px 4px;
  border-radius: 10px;
  font-size: 0.75rem;
  line-height: 1.2;
  text-align: center;
}
.items button span {
  max-width: 100%;
  overflow-wrap: break-word;
}
.items button:active {
  background: var(--muted);
}
.items button[aria-pressed='true'] {
  color: var(--primary);
  background: color-mix(in srgb, var(--primary) 12%, transparent);
}
</style>
