<script setup lang="ts">
import {
  PhCaretDown,
  PhCheck,
  PhFilePlus,
  PhHouse,
  PhList,
  PhX,
} from '@phosphor-icons/vue';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { libraryAvailable, useLibraryHome } from '@/composables/useLibraryHome';
import { EventBus } from '@/eventBus';
import type { CloseWorkspacesArgs } from '@/ipc/ipcChannels';
import { CloseWorkspacesDisposition, IpcMainChannels } from '@/ipc/ipcChannels';

import type { PhoneMode } from './phoneTab';

defineProps<{
  title: string;
  documents: { id: string; label: string }[];
  selectedId: string;
  // Interpretation files are only written, so they have no Sing mode.
  canSing: boolean;
}>();

const mode = defineModel<PhoneMode>('mode', { required: true });

const emit = defineEmits<{
  (event: 'select-document', id: string): void;
  (event: 'open-menu'): void;
}>();

const libraryHome = useLibraryHome();

function closeDocument() {
  EventBus.$emit(IpcMainChannels.CloseWorkspaces, {
    disposition: CloseWorkspacesDisposition.SELF,
  } as CloseWorkspacesArgs);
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
          @select="EventBus.$emit(IpcMainChannels.FileMenuNewScore)"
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

    <div
      v-if="canSing"
      class="phone-mode"
      role="radiogroup"
      :aria-label="$t(($) => $.toolbar.phone.mode, { ns: 'toolbar' })"
    >
      <button
        v-for="id in ['sing', 'edit'] as const"
        :key="id"
        type="button"
        role="radio"
        :aria-checked="mode === id"
        @click="mode = id"
      >
        {{ $t(($) => $.toolbar.phone[id], { ns: 'toolbar' }) }}
      </button>
    </div>

    <button
      type="button"
      class="phone-icon-button"
      aria-haspopup="dialog"
      :aria-label="$t(($) => $.toolbar.phone.menu, { ns: 'toolbar' })"
      @click="emit('open-menu')"
    >
      <PhList class="size-6" />
    </button>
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
.phone-title:active,
.phone-icon-button:active {
  background: var(--chrome-hover, rgb(0 0 0 / 8%));
}
.phone-mode {
  display: flex;
  flex: none;
  padding: 3px;
  border-radius: 999px;
  background: var(--muted);
}
.phone-mode button {
  min-height: 38px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--muted-foreground);
}
.phone-mode button[aria-checked='true'] {
  color: var(--primary-foreground);
  background: var(--primary);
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
  .phone-mode button {
    padding: 0 10px;
    font-size: 0.8125rem;
  }
}
@media (max-height: 520px) {
  .phone-top-bar {
    min-height: 44px;
    padding: 0 4px;
  }
  .phone-mode button {
    min-height: 34px;
  }
}
</style>
