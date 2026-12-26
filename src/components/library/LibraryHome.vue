<template>
  <div
    class="library-home"
    :class="{ phone, dropping }"
    data-editor-shortcuts="ignore"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDropFiles"
  >
    <header class="library-bar">
      <div class="brand">
        <OrthodoxCross class="cross" />
        <span class="brand-title">{{ appTitle }}</span>
      </div>

      <div v-if="!phone || searchOpen" class="search" :class="{ open: phone }">
        <PhMagnifyingGlass class="search-icon" />
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          :placeholder="t(($) => $.toolbar.library.search, { ns: 'toolbar' })"
          :aria-label="t(($) => $.toolbar.library.search, { ns: 'toolbar' })"
          @keydown.escape="closeSearch"
        />
        <button
          v-if="query || phone"
          type="button"
          class="bar-icon small"
          :aria-label="
            t(($) => $.toolbar.library.clearSearch, { ns: 'toolbar' })
          "
          @click="closeSearch"
        >
          <PhX />
        </button>
      </div>

      <div v-if="!(phone && searchOpen)" class="bar-actions">
        <button
          v-if="phone"
          type="button"
          class="bar-icon"
          :aria-label="t(($) => $.toolbar.library.search, { ns: 'toolbar' })"
          @click="openSearch"
        >
          <PhMagnifyingGlass />
        </button>
        <button
          type="button"
          class="editor-button"
          :aria-label="
            t(($) => $.toolbar.library.backToEditor, { ns: 'toolbar' })
          "
          @click="hide"
        >
          <span>{{
            t(($) => $.toolbar.library.backToEditor, { ns: 'toolbar' })
          }}</span>
          <PhArrowRight />
        </button>
      </div>
    </header>

    <div v-if="showIosHint" class="ios-hint">
      <PhExport class="size-5 shrink-0" />
      <span>{{
        t(($) => $.toolbar.library.installIos, { ns: 'toolbar' })
      }}</span>
      <Button size="sm" variant="outline" @click="dismissIosHint">
        {{ t(($) => $.toolbar.library.gotIt, { ns: 'toolbar' }) }}
      </Button>
    </div>

    <div class="library-toolbar">
      <nav
        class="crumbs"
        :aria-label="t(($) => $.toolbar.library.library, { ns: 'toolbar' })"
      >
        <template v-if="searching">
          <span class="crumb current">
            {{ t(($) => $.toolbar.library.search, { ns: 'toolbar' }) }}
          </span>
        </template>
        <template v-else>
          <button
            type="button"
            class="crumb"
            :class="{
              current: currentFolderId == null,
              target: dropTarget === 'root',
            }"
            @click="openFolder(null)"
            @dragover="onItemDragOver($event, 'root')"
            @dragleave="dropTarget = null"
            @drop="onItemDrop($event, null)"
          >
            <PhHouse class="size-4" />
            <span>{{
              t(($) => $.toolbar.library.library, { ns: 'toolbar' })
            }}</span>
          </button>
          <template v-for="folder in breadcrumb" :key="folder.id">
            <PhCaretRight class="crumb-separator" />
            <button
              type="button"
              class="crumb"
              :class="{
                current: folder.id === currentFolderId,
                target: dropTarget === folder.id,
              }"
              @click="openFolder(folder.id)"
              @dragover="onItemDragOver($event, folder.id)"
              @dragleave="dropTarget = null"
              @drop="onItemDrop($event, folder.id)"
            >
              {{ folder.name }}
            </button>
          </template>
        </template>
      </nav>

      <div class="toolbar-actions">
        <template v-if="!phone">
          <Button @click="newScore">
            <PhPlus />{{
              t(($) => $.toolbar.library.newScore, { ns: 'toolbar' })
            }}
          </Button>
          <Button variant="outline" @click="promptNewFolder">
            <PhFolderPlus />{{
              t(($) => $.toolbar.library.newFolder, { ns: 'toolbar' })
            }}
          </Button>
          <Button
            variant="outline"
            :title="t(($) => $.toolbar.library.importHint, { ns: 'toolbar' })"
            @click="pickFiles"
          >
            <PhUploadSimple />{{
              t(($) => $.toolbar.library.import, { ns: 'toolbar' })
            }}
          </Button>
        </template>
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              variant="ghost"
              :size="phone ? 'icon-lg' : 'default'"
              :aria-label="t(($) => $.toolbar.library.sort, { ns: 'toolbar' })"
            >
              <PhArrowsDownUp />
              <span v-if="!phone">{{ sortLabel }}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup v-model="sort">
              <DropdownMenuRadioItem value="updated" :class="menuItemClass">
                {{ t(($) => $.toolbar.library.sortRecent, { ns: 'toolbar' }) }}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="name" :class="menuItemClass">
                {{ t(($) => $.toolbar.library.sortName, { ns: 'toolbar' }) }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>

    <main class="library-list">
      <p v-if="loadError" class="empty">
        {{ t(($) => $.toolbar.library.libraryUnavailable, { ns: 'toolbar' }) }}
      </p>

      <div v-else-if="isEmpty" class="empty">
        <PhFolderSimpleDashed class="empty-icon" />
        <template v-if="searching">
          <p class="empty-title">
            {{
              t(($) => $.toolbar.library.noResults, { ns: 'toolbar', query })
            }}
          </p>
        </template>
        <template v-else-if="currentFolderId != null">
          <p class="empty-title">
            {{ t(($) => $.toolbar.library.emptyFolder, { ns: 'toolbar' }) }}
          </p>
        </template>
        <template v-else>
          <p class="empty-title">
            {{ t(($) => $.toolbar.library.emptyLibrary, { ns: 'toolbar' }) }}
          </p>
          <p class="empty-hint">
            {{
              t(($) => $.toolbar.library.emptyLibraryHint, { ns: 'toolbar' })
            }}
          </p>
          <div class="empty-actions">
            <Button size="lg" @click="newScore">
              <PhPlus />{{
                t(($) => $.toolbar.library.newScore, { ns: 'toolbar' })
              }}
            </Button>
            <Button size="lg" variant="outline" @click="pickFiles">
              <PhUploadSimple />{{
                t(($) => $.toolbar.library.import, { ns: 'toolbar' })
              }}
            </Button>
          </div>
        </template>
      </div>

      <ul v-else class="items" role="list">
        <li
          v-for="folder in listing.folders"
          :key="folder.id"
          class="item"
          :class="{ target: dropTarget === folder.id }"
          draggable="true"
          @dragstart="onItemDragStart($event, 'folder', folder.id)"
          @dragover="onItemDragOver($event, folder.id)"
          @dragleave="dropTarget = null"
          @drop="onItemDrop($event, folder.id)"
        >
          <button
            type="button"
            class="item-main"
            @click="openFolder(folder.id)"
          >
            <PhFolderSimple weight="fill" class="item-icon folder" />
            <span class="item-text">
              <span class="item-name">{{ folder.name }}</span>
              <span class="item-meta">{{ itemMeta(folder) }}</span>
            </span>
          </button>
          <ItemMenu
            :label="t(($) => $.toolbar.library.moreActions, { ns: 'toolbar' })"
            :item-class="menuItemClass"
            :actions="folderActions(folder)"
          />
        </li>
        <li
          v-for="doc in listing.documents"
          :key="doc.id"
          class="item"
          draggable="true"
          @dragstart="onItemDragStart($event, 'document', doc.id)"
        >
          <button type="button" class="item-main" @click="openDocument(doc)">
            <PhMusicNotesSimple class="item-icon score" />
            <span class="item-text">
              <span class="item-name">{{ doc.name }}</span>
              <span class="item-meta">{{ itemMeta(doc) }}</span>
            </span>
          </button>
          <ItemMenu
            :label="t(($) => $.toolbar.library.moreActions, { ns: 'toolbar' })"
            :item-class="menuItemClass"
            :actions="documentActions(doc)"
          />
        </li>
      </ul>
    </main>

    <DropdownMenu v-if="phone">
      <DropdownMenuTrigger as-child>
        <button
          type="button"
          class="fab"
          :aria-label="t(($) => $.toolbar.library.newScore, { ns: 'toolbar' })"
        >
          <PhPlus weight="bold" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" class="min-w-56">
        <DropdownMenuItem :class="menuItemClass" @select="newScore">
          <PhMusicNotesSimple />{{
            t(($) => $.toolbar.library.newScore, { ns: 'toolbar' })
          }}
        </DropdownMenuItem>
        <DropdownMenuItem :class="menuItemClass" @select="promptNewFolder">
          <PhFolderPlus />{{
            t(($) => $.toolbar.library.newFolder, { ns: 'toolbar' })
          }}
        </DropdownMenuItem>
        <DropdownMenuItem :class="menuItemClass" @select="pickFiles">
          <PhUploadSimple />{{
            t(($) => $.toolbar.library.import, { ns: 'toolbar' })
          }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    <div v-if="dropping" class="drop-hint">
      <PhUploadSimple class="size-8" />
      <span>{{
        t(($) => $.toolbar.library.dropToImport, { ns: 'toolbar' })
      }}</span>
    </div>

    <input
      ref="filePicker"
      type="file"
      class="hidden"
      multiple
      accept=".byz,.byzx,.pdf,application/pdf"
      @change="onFilesPicked"
    />

    <Dialog v-model:open="nameDialog.open">
      <DialogContent class="sm:max-w-sm" data-editor-shortcuts="ignore">
        <form class="grid gap-4" @submit.prevent="submitName">
          <DialogHeader>
            <DialogTitle>{{ nameDialog.title }}</DialogTitle>
          </DialogHeader>
          <Input
            v-model="nameDialog.value"
            class="h-11 text-base"
            :aria-label="nameDialog.title"
            autofocus
            @focus="($event.target as HTMLInputElement).select()"
          />
          <DialogFooter class="gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              @click="nameDialog.open = false"
            >
              {{ t(($) => $.toolbar.library.cancel, { ns: 'toolbar' }) }}
            </Button>
            <Button
              type="submit"
              size="lg"
              :disabled="!nameDialog.value.trim()"
            >
              {{ nameDialog.confirm }}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog v-model:open="moveDialog.open">
      <DialogContent class="sm:max-w-md" data-editor-shortcuts="ignore">
        <DialogHeader>
          <DialogTitle>
            {{
              t(($) => $.toolbar.library.moveTitle, {
                ns: 'toolbar',
                name: moveDialog.name,
              })
            }}
          </DialogTitle>
        </DialogHeader>
        <div class="move-list" role="listbox">
          <button
            v-for="option in moveOptions"
            :key="option.id ?? 'root'"
            type="button"
            role="option"
            class="move-option"
            :class="{ selected: moveDialog.target === option.id }"
            :aria-selected="moveDialog.target === option.id"
            :disabled="option.disabled"
            :style="{ paddingInlineStart: `${0.75 + option.depth * 1.25}rem` }"
            @click="moveDialog.target = option.id"
          >
            <PhHouse v-if="option.id == null" class="size-5" />
            <PhFolderSimple v-else weight="fill" class="size-5 folder" />
            <span class="truncate">{{ option.name }}</span>
          </button>
        </div>
        <DialogFooter class="gap-2">
          <Button variant="outline" size="lg" @click="moveDialog.open = false">
            {{ t(($) => $.toolbar.library.cancel, { ns: 'toolbar' }) }}
          </Button>
          <Button size="lg" @click="submitMove">
            {{ t(($) => $.toolbar.library.moveHere, { ns: 'toolbar' }) }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog v-model:open="deleteDialog.open">
      <AlertDialogContent data-editor-shortcuts="ignore">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{
              t(($) => $.toolbar.library.deleteTitle, {
                ns: 'toolbar',
                name: deleteDialog.name,
              })
            }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{
              deleteDialog.kind === 'folder'
                ? t(($) => $.toolbar.library.deleteFolder, { ns: 'toolbar' })
                : t(($) => $.toolbar.library.deleteScore, { ns: 'toolbar' })
            }}
            <template v-if="deleteDialog.kind === 'folder'">
              <br />
              {{
                t(($) => $.toolbar.library.scoresInside, {
                  ns: 'toolbar',
                  count: deleteDialog.count,
                })
              }}
            </template>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">
            {{ t(($) => $.toolbar.library.cancel, { ns: 'toolbar' }) }}
          </AlertDialogCancel>
          <AlertDialogAction
            size="lg"
            variant="destructive"
            @click="confirmDelete"
          >
            {{ t(($) => $.toolbar.library.delete, { ns: 'toolbar' }) }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import {
  PhArrowRight,
  PhArrowsDownUp,
  PhCaretRight,
  PhCopy,
  PhDownloadSimple,
  PhExport,
  PhFolderPlus,
  PhFolderSimple,
  PhFolderSimpleDashed,
  PhHouse,
  PhMagnifyingGlass,
  PhMusicNotesSimple,
  PhPencilSimple,
  PhPlus,
  PhShareNetwork,
  PhTrash,
  PhUploadSimple,
  PhX,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import { toast } from 'vue-sonner';

import type { LibraryItemAction } from '@/components/library/libraryItemAction';
import ItemMenu from '@/components/library/LibraryItemMenu.vue';
import OrthodoxCross from '@/components/library/OrthodoxCross.vue';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useEditorServices } from '@/composables/useEditorServices';
import { LibraryEvents, useLibraryHome } from '@/composables/useLibraryHome';
import { usePhoneLayout } from '@/composables/usePhoneLayout';
import { EventBus } from '@/eventBus';
import { createNewLibraryScore } from '@/services/audio/BaseRuleset';
import { canShareFile, shareFile } from '@/services/ipc/shareFile';
import {
  createDocument,
  createFolder,
  deleteItems,
  duplicateDocument,
  listLibrary,
  moveItems,
  onLibraryChange,
  readDocument,
  renameItem,
} from '@/services/library/LibraryStore';
import type {
  LibraryContents,
  LibraryDocument,
  LibraryFolder,
  LibrarySort,
} from '@/services/library/LibraryTree';
import {
  canMoveFolder,
  documentNameFromFile,
  folderContents,
  folderListing,
  folderPath,
  folderTree,
  searchLibrary,
} from '@/services/library/LibraryTree';
import { createScoreFile } from '@/services/library/scoreFile';
import { SaveService } from '@/services/SaveService';
import { downloadFile } from '@/utils/downloadFile';
import { readScoreFile } from '@/utils/readScoreFile';

type ItemKind = 'folder' | 'document';

const { t, i18next } = useTranslation();

const appTitle = import.meta.env.VITE_TITLE;
const menuItemClass = 'min-h-11 gap-3 text-sm';
const { pdfImporter } = useEditorServices();
const { visible, hide } = useLibraryHome();
const phone = usePhoneLayout();

const contents = ref<LibraryContents>({ folders: [], documents: [] });
const loadError = ref(false);
const currentFolderId = ref<string | null>(
  localStorage.getItem('st-george-library-folder'),
);
const sort = ref<LibrarySort>(
  localStorage.getItem('st-george-library-sort') === 'name'
    ? 'name'
    : 'updated',
);
const query = ref('');
const searchOpen = ref(false);
const searchInput = useTemplateRef<HTMLInputElement>('searchInput');
const filePicker = useTemplateRef<HTMLInputElement>('filePicker');

watch(currentFolderId, (id) => {
  if (id == null) {
    localStorage.removeItem('st-george-library-folder');
  } else {
    localStorage.setItem('st-george-library-folder', id);
  }
});
watch(sort, (value) => localStorage.setItem('st-george-library-sort', value));

async function refresh() {
  try {
    contents.value = await listLibrary();
    loadError.value = false;
    if (
      currentFolderId.value != null &&
      !contents.value.folders.some((f) => f.id === currentFolderId.value)
    ) {
      currentFolderId.value = null;
    }
  } catch (error) {
    console.error(error);
    loadError.value = true;
  }
}

let stopListening: (() => void) | null = null;
onMounted(() => {
  void refresh();
  stopListening = onLibraryChange(() => void refresh());
});
onBeforeUnmount(() => stopListening?.());
watch(visible, (shown) => {
  if (shown) {
    void refresh();
  }
});

const searching = computed(() => query.value.trim() !== '');
const listing = computed(() =>
  searching.value
    ? searchLibrary(contents.value, query.value, sort.value)
    : folderListing(contents.value, currentFolderId.value, sort.value),
);
const isEmpty = computed(
  () =>
    listing.value.folders.length === 0 && listing.value.documents.length === 0,
);
const breadcrumb = computed(() =>
  folderPath(contents.value.folders, currentFolderId.value),
);
const sortLabel = computed(() =>
  sort.value === 'name'
    ? t(($) => $.toolbar.library.sortName, { ns: 'toolbar' })
    : t(($) => $.toolbar.library.sortRecent, { ns: 'toolbar' }),
);

// Today's changes show the time, older ones the date.
const timeFormat = computed(
  () => new Intl.DateTimeFormat(i18next.language, { timeStyle: 'short' }),
);
const dateFormat = computed(
  () => new Intl.DateTimeFormat(i18next.language, { dateStyle: 'medium' }),
);

function formatChanged(time: number) {
  return new Date(time).toDateString() === new Date().toDateString()
    ? timeFormat.value.format(time)
    : dateFormat.value.format(time);
}

function itemMeta(item: LibraryFolder | LibraryDocument) {
  const changed = t(($) => $.toolbar.library.changed, {
    ns: 'toolbar',
    date: formatChanged(item.updatedAt),
  });
  if (!searching.value) {
    return changed;
  }
  const parentId = 'parentId' in item ? item.parentId : item.folderId;
  const path = [
    t(($) => $.toolbar.library.library, { ns: 'toolbar' }),
    ...folderPath(contents.value.folders, parentId).map((f) => f.name),
  ].join(' / ');
  return `${path} \u00b7 ${changed}`;
}

function openFolder(id: string | null) {
  currentFolderId.value = id;
  query.value = '';
  searchOpen.value = false;
}

function openSearch() {
  searchOpen.value = true;
  void nextTick(() => searchInput.value?.focus());
}

function closeSearch() {
  query.value = '';
  searchOpen.value = false;
}

function showError(title: string, error: unknown) {
  console.error(error);
  toast.error(title, {
    description: error instanceof Error ? error.message : undefined,
  });
}

async function openDocument(doc: LibraryDocument) {
  try {
    const data = await readDocument(doc.id);
    EventBus.$emit(LibraryEvents.Open, { id: doc.id, name: doc.name, data });
  } catch (error) {
    showError(
      t(($) => $.toast.editor.openFailed, { ns: 'toast' }),
      error,
    );
  }
}

function newScore() {
  EventBus.$emit(LibraryEvents.New, { folderId: currentFolderId.value });
}

// New folder and rename share one name dialog.
const nameDialog = reactive({
  open: false,
  title: '',
  confirm: '',
  value: '',
  submit: null as ((name: string) => Promise<void>) | null,
});

function promptNewFolder() {
  Object.assign(nameDialog, {
    open: true,
    title: t(($) => $.toolbar.library.newFolder, { ns: 'toolbar' }),
    confirm: t(($) => $.toolbar.library.create, { ns: 'toolbar' }),
    value: t(($) => $.toolbar.library.newFolder, { ns: 'toolbar' }),
    submit: async (name: string) => {
      await createFolder(name, currentFolderId.value);
    },
  });
}

function promptRename(kind: ItemKind, id: string, name: string) {
  Object.assign(nameDialog, {
    open: true,
    title: t(($) => $.toolbar.library.rename, { ns: 'toolbar' }),
    confirm: t(($) => $.toolbar.library.save, { ns: 'toolbar' }),
    value: name,
    submit: async (newName: string) => {
      const saved = await renameItem(kind, id, newName);
      if (kind === 'document') {
        EventBus.$emit(LibraryEvents.Renamed, { id, name: saved });
      }
    },
  });
}

async function submitName() {
  const name = nameDialog.value.trim();
  if (!name) {
    return;
  }
  nameDialog.open = false;
  try {
    await nameDialog.submit?.(name);
  } catch (error) {
    showError(nameDialog.title, error);
  }
}

const moveDialog = reactive({
  open: false,
  name: '',
  kind: 'document' as ItemKind,
  id: '',
  target: null as string | null,
});

const moveOptions = computed(() => [
  {
    id: null,
    name: t(($) => $.toolbar.library.library, { ns: 'toolbar' }),
    depth: 0,
    disabled: false,
  },
  ...folderTree(contents.value.folders).map(({ folder, depth }) => ({
    id: folder.id as string | null,
    name: folder.name,
    depth: depth + 1,
    disabled:
      moveDialog.kind === 'folder' &&
      !canMoveFolder(contents.value.folders, moveDialog.id, folder.id),
  })),
]);

function promptMove(kind: ItemKind, id: string, name: string) {
  const item =
    kind === 'folder'
      ? contents.value.folders.find((f) => f.id === id)
      : contents.value.documents.find((d) => d.id === id);
  Object.assign(moveDialog, {
    open: true,
    name,
    kind,
    id,
    target:
      item == null ? null : 'parentId' in item ? item.parentId : item.folderId,
  });
}

async function submitMove() {
  moveDialog.open = false;
  try {
    await moveItems(
      [{ kind: moveDialog.kind, id: moveDialog.id }],
      moveDialog.target,
    );
  } catch (error) {
    showError(
      t(($) => $.toolbar.library.moveTo, { ns: 'toolbar' }),
      error,
    );
  }
}

const deleteDialog = reactive({
  open: false,
  kind: 'document' as ItemKind,
  id: '',
  name: '',
  count: 0,
});

function promptDelete(kind: ItemKind, id: string, name: string) {
  Object.assign(deleteDialog, {
    open: true,
    kind,
    id,
    name,
    count:
      kind === 'folder'
        ? folderContents(contents.value, id).documentIds.length
        : 1,
  });
}

async function confirmDelete() {
  try {
    const ids = await deleteItems([
      { kind: deleteDialog.kind, id: deleteDialog.id },
    ]);
    EventBus.$emit(LibraryEvents.Deleted, { ids });
  } catch (error) {
    showError(
      t(($) => $.toolbar.library.delete, { ns: 'toolbar' }),
      error,
    );
  }
}

async function download(doc: LibraryDocument) {
  try {
    const file = await createScoreFile(doc.name, await readDocument(doc.id));
    await downloadFile(file.name, file);
  } catch (error) {
    showError(
      t(($) => $.toolbar.library.download, { ns: 'toolbar' }),
      error,
    );
  }
}

async function share(doc: LibraryDocument) {
  try {
    await shareFile(
      await createScoreFile(doc.name, await readDocument(doc.id)),
    );
  } catch (error) {
    showError(
      t(($) => $.toolbar.phone.shareFailed, { ns: 'toolbar' }),
      error,
    );
  }
}
const canShareScores = canShareFile(
  new File([], 'score.byz', { type: 'application/octet-stream' }),
);

function folderActions(folder: LibraryFolder): LibraryItemAction[] {
  return [
    {
      label: t(($) => $.toolbar.library.rename, { ns: 'toolbar' }),
      icon: PhPencilSimple,
      run: () => promptRename('folder', folder.id, folder.name),
    },
    {
      label: t(($) => $.toolbar.library.moveTo, { ns: 'toolbar' }),
      icon: PhFolderSimple,
      run: () => promptMove('folder', folder.id, folder.name),
    },
    {
      label: t(($) => $.toolbar.library.delete, { ns: 'toolbar' }),
      icon: PhTrash,
      destructive: true,
      run: () => promptDelete('folder', folder.id, folder.name),
    },
  ];
}

function documentActions(doc: LibraryDocument): LibraryItemAction[] {
  return [
    {
      label: t(($) => $.toolbar.library.rename, { ns: 'toolbar' }),
      icon: PhPencilSimple,
      run: () => promptRename('document', doc.id, doc.name),
    },
    {
      label: t(($) => $.toolbar.library.moveTo, { ns: 'toolbar' }),
      icon: PhFolderSimple,
      run: () => promptMove('document', doc.id, doc.name),
    },
    {
      label: t(($) => $.toolbar.library.duplicate, { ns: 'toolbar' }),
      icon: PhCopy,
      run: () =>
        void duplicateDocument(doc.id).catch((error) =>
          showError(
            t(($) => $.toolbar.library.duplicate, { ns: 'toolbar' }),
            error,
          ),
        ),
    },
    ...(canShareScores
      ? [
          {
            label: t(($) => $.toolbar.phone.share, { ns: 'toolbar' }),
            icon: PhShareNetwork,
            run: () => void share(doc),
          },
        ]
      : []),
    {
      label: t(($) => $.toolbar.library.download, { ns: 'toolbar' }),
      icon: PhDownloadSimple,
      run: () => void download(doc),
    },
    {
      label: t(($) => $.toolbar.library.delete, { ns: 'toolbar' }),
      icon: PhTrash,
      destructive: true,
      run: () => promptDelete('document', doc.id, doc.name),
    },
  ];
}

// Importing: scores are stored as they are; PDF scores are converted.
function pickFiles() {
  filePicker.value!.click();
}

async function onFilesPicked() {
  const picker = filePicker.value!;
  const files = Array.from(picker.files ?? []);
  picker.value = '';
  await importFiles(files);
}

async function scoreDataFromFile(file: File) {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const result = await pdfImporter.import(
      new Uint8Array(await file.arrayBuffer()),
    );
    if (result.noteCount === 0) {
      throw new Error(
        t(($) => $.toast.editor.pdfImportNoNotation, { ns: 'toast' }),
      );
    }
    const score = createNewLibraryScore();
    if (result.pageSetup?.melkiteRtl != null) {
      score.pageSetup.melkiteRtl = result.pageSetup.melkiteRtl;
    }
    if (result.pageSetup?.neumeDefaultFontFamily != null) {
      score.pageSetup.neumeDefaultFontFamily =
        result.pageSetup.neumeDefaultFontFamily;
    }
    score.staff.elements.unshift(...result.elements);
    return {
      data: JSON.stringify(SaveService.SaveScoreToJson(score)),
      isRuleset: false,
    };
  }
  const data = await readScoreFile(file);
  // Refuse files that are not scores before they reach the library.
  const { isRuleset } = SaveService.LoadScoreFromJson(JSON.parse(data));
  return { data, isRuleset };
}

async function importFiles(files: File[]) {
  const scoreFiles = files.filter((file) => /\.(byzx?|pdf)$/i.test(file.name));
  if (scoreFiles.length === 0) {
    return;
  }
  const folderId = searching.value ? null : currentFolderId.value;
  const addedScores: string[] = [];
  const addedRulesets: string[] = [];
  for (const file of scoreFiles) {
    const toastId = toast.loading(
      t(($) => $.toolbar.library.importing, { ns: 'toolbar', name: file.name }),
    );
    try {
      const { data, isRuleset } = await scoreDataFromFile(file);
      const doc = await createDocument(
        documentNameFromFile(file.name) || file.name,
        isRuleset ? null : folderId,
        data,
        isRuleset,
      );
      if (isRuleset) {
        addedRulesets.push(doc.name);
      } else {
        addedScores.push(doc.name);
      }
      toast.dismiss(toastId);
    } catch (error) {
      console.error(error);
      toast.error(
        t(($) => $.toolbar.library.importFailed, {
          ns: 'toolbar',
          name: file.name,
        }),
        {
          id: toastId,
          description: error instanceof Error ? error.message : undefined,
        },
      );
    }
  }
  if (addedScores.length > 0) {
    toast.success(
      t(($) => $.toolbar.library.imported, { ns: 'toolbar' }),
      {
        description: addedScores.join(', '),
      },
    );
  }
  if (addedRulesets.length > 0) {
    toast.success(
      t(($) => $.toolbar.interpretation.imported, { ns: 'toolbar' }),
      {
        description: t(($) => $.toolbar.interpretation.importedInPane, {
          ns: 'toolbar',
          names: addedRulesets.join(', '),
        }),
      },
    );
  }
}

// Dragging: files from the computer import into the open folder; library
// items dropped on a folder or the path above move there.
const dropping = ref(false);
const dropTarget = ref<string | null>(null);
let dragDepth = 0;
const ITEM_TYPE = 'application/x-st-george-library-item';

function hasFiles(event: DragEvent) {
  return event.dataTransfer?.types.includes('Files') ?? false;
}

function onDragEnter(event: DragEvent) {
  if (hasFiles(event)) {
    dragDepth++;
    dropping.value = true;
  }
}

function onDragOver(event: DragEvent) {
  if (hasFiles(event)) {
    event.preventDefault();
  }
}

function onDragLeave(event: DragEvent) {
  if (hasFiles(event) && --dragDepth <= 0) {
    dragDepth = 0;
    dropping.value = false;
  }
}

function onDropFiles(event: DragEvent) {
  if (!hasFiles(event)) {
    return;
  }
  event.preventDefault();
  dragDepth = 0;
  dropping.value = false;
  void importFiles(Array.from(event.dataTransfer!.files));
}

function onItemDragStart(event: DragEvent, kind: ItemKind, id: string) {
  event.dataTransfer!.effectAllowed = 'move';
  event.dataTransfer!.setData(ITEM_TYPE, JSON.stringify({ kind, id }));
}

function onItemDragOver(event: DragEvent, target: string) {
  if (event.dataTransfer?.types.includes(ITEM_TYPE)) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    dropTarget.value = target;
  }
}

function onItemDrop(event: DragEvent, folderId: string | null) {
  const data = event.dataTransfer?.getData(ITEM_TYPE);
  dropTarget.value = null;
  if (!data) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const item = JSON.parse(data) as { kind: ItemKind; id: string };
  if (item.kind === 'folder' && item.id === folderId) {
    return;
  }
  void moveItems([item], folderId).catch((error) =>
    showError(
      t(($) => $.toolbar.library.moveTo, { ns: 'toolbar' }),
      error,
    ),
  );
}

// iPhone and iPad: point out how to install the app from Safari.
const isIos =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone =
  (navigator as Navigator & { standalone?: boolean }).standalone === true ||
  window.matchMedia('(display-mode: standalone)').matches;
const showIosHint = ref(
  isIos &&
    !isStandalone &&
    localStorage.getItem('st-george-ios-hint-dismissed') == null,
);

function dismissIosHint() {
  showIosHint.value = false;
  localStorage.setItem('st-george-ios-hint-dismissed', '1');
}
</script>

<style scoped>
.library-home {
  --library-red: #a41426;
  --library-gold: #f2c94c;

  position: fixed;
  inset: 0;
  z-index: 45;
  display: flex;
  flex-direction: column;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) 0
    env(safe-area-inset-left);
  background: var(--background);
  color: var(--foreground);
}

.library-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 1rem;
  min-height: 3.75rem;
  margin: calc(-1 * env(safe-area-inset-top))
    calc(-1 * env(safe-area-inset-right)) 0 calc(-1 * env(safe-area-inset-left));
  padding: calc(0.5rem + env(safe-area-inset-top))
    calc(1rem + env(safe-area-inset-right)) 0.5rem
    calc(1rem + env(safe-area-inset-left));
  background: linear-gradient(180deg, #b51a2e 0%, var(--library-red) 100%);
  color: #fff;
  box-shadow: inset 0 -2px 0 rgb(242 201 76 / 55%);
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.cross {
  flex: none;
  height: 2.5rem;
}

.brand-title {
  overflow: hidden;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: 0.01em;
  color: #fff7dc;
}

.search {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  max-width: 28rem;
  margin-inline-start: auto;
}

.search input {
  width: 100%;
  height: 2.5rem;
  padding: 0 2.5rem 0 2.5rem;
  border: 1px solid rgb(255 255 255 / 30%);
  border-radius: 999px;
  background: rgb(255 255 255 / 14%);
  color: #fff;
  font-size: 0.95rem;
  outline: none;
}

.search input::placeholder {
  color: rgb(255 255 255 / 75%);
}

.search input:focus {
  border-color: var(--library-gold);
  background: rgb(255 255 255 / 22%);
}

.search input::-webkit-search-cancel-button {
  display: none;
}

.search-icon {
  position: absolute;
  inset-inline-start: 0.85rem;
  width: 1.1rem;
  height: 1.1rem;
  pointer-events: none;
}

.search .bar-icon {
  position: absolute;
  inset-inline-end: 0.15rem;
}

.bar-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.25rem;
}

.search:not(.open) + .bar-actions {
  margin-inline-start: 0;
}

.bar-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 999px;
  color: inherit;
}

.bar-icon.small {
  width: 2.25rem;
  height: 2.25rem;
}

.bar-icon:hover,
.bar-icon:focus-visible {
  background: rgb(255 255 255 / 16%);
}

.bar-icon :deep(svg) {
  width: 1.4rem;
  height: 1.4rem;
}

.editor-button {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 2.5rem;
  padding: 0 1rem;
  border: 1px solid rgb(242 201 76 / 70%);
  border-radius: 999px;
  color: #fff7dc;
  font-weight: 600;
}

@media (max-width: 480px) {
  .library-bar {
    gap: 0.5rem;
    padding-inline: calc(0.75rem + env(safe-area-inset-left))
      calc(0.75rem + env(safe-area-inset-right));
  }

  .editor-button {
    flex: 0 1 auto;
    min-width: 0;
    padding: 0 0.75rem;
    font-size: 0.875rem;
  }
}

@media (max-width: 340px) {
  .editor-button span {
    display: none;
  }
}

.editor-button:hover,
.editor-button:focus-visible {
  background: rgb(242 201 76 / 18%);
}

.ios-hint {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 1rem;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--library-gold) 18%, var(--background));
  font-size: 0.875rem;
}

.ios-hint span {
  flex: 1;
}

.library-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border);
}

.crumbs {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.15rem;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.crumb {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.25rem;
  padding: 0 0.5rem;
  border-radius: 6px;
  color: var(--muted-foreground);
  font-size: 0.95rem;
  white-space: nowrap;
}

.crumb:hover,
.crumb.target {
  background: var(--muted);
  color: var(--foreground);
}

.crumb.current {
  color: var(--foreground);
  font-weight: 600;
}

.crumb-separator {
  flex: none;
  width: 0.9rem;
  height: 0.9rem;
  color: var(--muted-foreground);
}

.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
}

.library-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem 0 calc(6rem + env(safe-area-inset-bottom));
}

.items {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr));
  gap: 0.5rem;
  padding: 0.5rem 1rem;
}

.item {
  display: flex;
  align-items: center;
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card, var(--background));
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}

.item:hover {
  border-color: color-mix(in srgb, var(--library-red) 45%, var(--border));
  box-shadow: 0 1px 4px rgb(0 0 0 / 8%);
}

.item.target {
  border-color: var(--library-red);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--library-red) 30%, transparent);
}

.item-main {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.85rem;
  min-width: 0;
  min-height: 4rem;
  padding: 0.6rem 0.25rem 0.6rem 0.9rem;
  text-align: start;
}

.item-icon {
  flex: none;
  width: 2rem;
  height: 2rem;
}

.item-icon.folder,
.folder {
  color: #c9971f;
}

.item-icon.score {
  color: var(--library-red);
}

.item-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.item-name {
  overflow: hidden;
  font-size: 0.975rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-meta {
  overflow: hidden;
  color: var(--muted-foreground);
  font-size: 0.8rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  max-width: 28rem;
  margin: 4rem auto;
  padding: 0 1.5rem;
  color: var(--muted-foreground);
  text-align: center;
}

.empty-icon {
  width: 3.5rem;
  height: 3.5rem;
  color: #c9971f;
}

.empty-title {
  color: var(--foreground);
  font-size: 1.1rem;
  font-weight: 600;
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.75rem;
  margin-top: 1rem;
}

.fab {
  position: absolute;
  inset-inline-end: calc(1.25rem + env(safe-area-inset-right));
  bottom: calc(1.25rem + env(safe-area-inset-bottom));
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3.75rem;
  height: 3.75rem;
  border: 2px solid var(--library-gold);
  border-radius: 999px;
  background: var(--library-red);
  color: #fff;
  box-shadow: 0 4px 14px rgb(0 0 0 / 30%);
}

.fab :deep(svg) {
  width: 1.6rem;
  height: 1.6rem;
}

.drop-hint {
  position: absolute;
  inset: 0.75rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  border: 3px dashed var(--library-red);
  border-radius: 16px;
  background: color-mix(in srgb, var(--background) 85%, transparent);
  color: var(--library-red);
  font-size: 1.1rem;
  font-weight: 600;
  pointer-events: none;
}

.move-list {
  display: flex;
  flex-direction: column;
  max-height: 50vh;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.move-option {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.75rem;
  padding-inline-end: 0.75rem;
  text-align: start;
}

.move-option:hover:not(:disabled) {
  background: var(--muted);
}

.move-option.selected {
  background: color-mix(in srgb, var(--library-red) 14%, transparent);
  font-weight: 600;
}

.move-option:disabled {
  opacity: 0.4;
}

/* Phones: one column of large rows, the title shortened, and the actions
   in a round button at the bottom. */
.phone .library-bar {
  gap: 0.5rem;
  min-height: 3.5rem;
  padding-inline: calc(0.75rem + env(safe-area-inset-left))
    calc(0.5rem + env(safe-area-inset-right));
}

.phone .cross {
  height: 2.25rem;
}

.phone .brand-title {
  font-size: 1.05rem;
}

.phone .bar-actions {
  margin-inline-start: auto;
}

.phone .search.open {
  max-width: none;
}

.phone .editor-button {
  padding: 0 0.75rem;
}

.phone .library-toolbar {
  gap: 0.25rem;
  padding: 0.25rem 0.5rem 0.25rem 0.75rem;
}

.phone .items {
  grid-template-columns: 1fr;
  gap: 0;
  padding: 0;
}

.phone .item {
  border: 0;
  border-bottom: 1px solid var(--border);
  border-radius: 0;
}

.phone .item:hover {
  box-shadow: none;
}

.phone .item-main {
  min-height: 4.25rem;
  padding-inline-start: 1rem;
}

@media (max-height: 520px) {
  .phone .library-bar {
    min-height: 3rem;
  }

  .phone .cross {
    height: 1.9rem;
  }

  .phone .item-main {
    min-height: 3.5rem;
  }

  .phone .items {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
