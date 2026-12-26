<script setup lang="ts">
import {
  PhCopy,
  PhDownloadSimple,
  PhEquals,
  PhPencilSimple,
  PhPlus,
  PhTrash,
  PhUploadSimple,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useTemplateRef,
} from 'vue';
import { toast } from 'vue-sonner';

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
import { Input } from '@/components/ui/input';
import { libraryAvailable, LibraryEvents } from '@/composables/useLibraryHome';
import { EventBus } from '@/eventBus';
import type { Score } from '@/models/Score';
import {
  BASE_RULESET_ID,
  BASE_RULESET_NAME,
  loadBaseRuleset,
} from '@/services/audio/BaseRuleset';
import type { InterpretationRule } from '@/services/audio/Interpretation';
import {
  exportRulesetBlob,
  parseImportedRulesetFile,
} from '@/services/audio/RulesetExchange';
import {
  createDocument,
  deleteItems,
  listLibrary,
  onLibraryChange,
  readDocument,
  renameItem,
} from '@/services/library/LibraryStore';
import {
  compareNames,
  folderPath,
  listRulesets,
} from '@/services/library/LibraryTree';
import { downloadFile } from '@/utils/downloadFile';

interface RulesetListItem {
  id: string;
  name: string;
  label: string;
}

const props = defineProps<{
  fileId?: string | null;
  hasEmbedded: boolean;
  missing: boolean;
  count?: number;
  invalidLines?: number[];
  embeddedRules?: readonly InterpretationRule[];
  embeddedName?: string;
  readOpenRuleset?: (id: string) => Score | undefined;
}>();

const emit = defineEmits<{
  select: [id: string | null | undefined];
  open: [id: string];
  create: [copyActive: boolean];
}>();

const { t } = useTranslation();
const personalFiles = ref<RulesetListItem[]>([]);
const files = computed<RulesetListItem[]>(() => [
  {
    id: BASE_RULESET_ID,
    name: BASE_RULESET_NAME,
    label: t(($) => $.toolbar.interpretation.defaultFile, {
      ns: 'toolbar',
      name: BASE_RULESET_NAME,
    }),
  },
  ...personalFiles.value,
]);
const failed = ref(false);
const filePicker = useTemplateRef<HTMLInputElement>('filePicker');

const selected = computed(() =>
  props.fileId === undefined && props.hasEmbedded
    ? 'embedded'
    : (props.fileId ?? ''),
);

const currentFile = computed(() =>
  props.fileId
    ? (files.value.find((file) => file.id === props.fileId) ?? null)
    : null,
);

const canExportEmbedded = computed(
  () =>
    props.embeddedRules?.some(
      (rule) =>
        rule.enabled && rule.written.length > 0 && rule.soundsLike.length > 0,
    ) ?? false,
);

async function refresh() {
  if (!libraryAvailable) {
    return;
  }
  try {
    const contents = await listLibrary();
    personalFiles.value = listRulesets(contents)
      .map((doc) => ({
        id: doc.id,
        name: doc.name,
        label: [
          ...folderPath(contents.folders, doc.folderId).map(
            (folder) => folder.name,
          ),
          doc.name,
        ].join(' / '),
      }))
      .sort((a, b) => compareNames(a.label, b.label));
    failed.value = false;
  } catch {
    failed.value = true;
  }
}

const unsubscribe = onLibraryChange(refresh);
onMounted(refresh);
onBeforeUnmount(unsubscribe);

function change(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  emit('select', id === 'embedded' ? undefined : id || null);
}

function pickFiles() {
  filePicker.value?.click();
}

async function onFilesPicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const picked = Array.from(input.files ?? []);
  input.value = '';
  if (picked.length === 0) {
    return;
  }

  const imported: { id: string; name: string }[] = [];
  for (const file of picked) {
    try {
      const parsed = await parseImportedRulesetFile(file);
      const doc = await createDocument(parsed.name, null, parsed.data, true);
      imported.push({ id: doc.id, name: doc.name });
    } catch (error) {
      console.error(error);
      toast.error(
        t(($) => $.toolbar.library.importFailed, {
          ns: 'toolbar',
          name: file.name,
        }),
        {
          description: t(($) => $.toolbar.interpretation.importError, {
            ns: 'toolbar',
          }),
        },
      );
    }
  }

  if (imported.length > 0) {
    await refresh();
    emit('select', imported[0].id);
    toast.success(
      t(($) => $.toolbar.interpretation.imported, { ns: 'toolbar' }),
      {
        description: imported.map((item) => item.name).join(', '),
      },
    );
  }
}

async function exportSelected() {
  try {
    if (selected.value === 'embedded') {
      if (!props.embeddedRules?.length) {
        return;
      }
      const exportName =
        props.embeddedName?.trim() ||
        t(($) => $.toolbar.interpretation.file, { ns: 'toolbar' });
      const { blob, fileName } = exportRulesetBlob(
        props.embeddedRules,
        exportName,
      );
      const saved = await downloadFile(fileName, blob);
      if (saved) {
        toast.success(
          t(($) => $.toolbar.interpretation.exported, { ns: 'toolbar' }),
          { description: fileName },
        );
      }
      return;
    }

    const file = currentFile.value;
    if (file == null) {
      return;
    }

    const openScore =
      file.id === BASE_RULESET_ID
        ? loadBaseRuleset()
        : props.readOpenRuleset?.(file.id);
    const { blob, fileName } =
      openScore != null
        ? exportRulesetBlob(openScore, file.name)
        : exportRulesetBlob(await readDocument(file.id), file.name);
    const saved = await downloadFile(fileName, blob);
    if (saved) {
      toast.success(
        t(($) => $.toolbar.interpretation.exported, { ns: 'toolbar' }),
        { description: fileName },
      );
    }
  } catch (error) {
    console.error(error);
    toast.error(
      t(($) => $.toolbar.interpretation.exportFailed, { ns: 'toolbar' }),
      {
        description: error instanceof Error ? error.message : undefined,
      },
    );
  }
}

const renameDialog = reactive({
  open: false,
  id: '',
  value: '',
});

function promptRename() {
  const file = currentFile.value;
  if (file == null) {
    return;
  }
  renameDialog.id = file.id;
  renameDialog.value = file.name;
  renameDialog.open = true;
}

async function submitRename() {
  const id = renameDialog.id;
  const name = renameDialog.value.trim();
  if (!id || !name) {
    return;
  }
  renameDialog.open = false;
  try {
    const saved = await renameItem('document', id, name);
    EventBus.$emit(LibraryEvents.Renamed, { id, name: saved });
  } catch (error) {
    console.error(error);
    toast.error(
      t(($) => $.toolbar.interpretation.renameFile, { ns: 'toolbar' }),
      {
        description: error instanceof Error ? error.message : undefined,
      },
    );
  }
}

const deleteDialog = reactive({
  open: false,
  id: '',
  name: '',
});

function promptDelete() {
  const file = currentFile.value;
  if (file == null) {
    return;
  }
  deleteDialog.id = file.id;
  deleteDialog.name = file.name;
  deleteDialog.open = true;
}

async function confirmDelete() {
  const id = deleteDialog.id;
  if (!id) {
    return;
  }
  deleteDialog.open = false;
  try {
    const ids = await deleteItems([{ kind: 'document', id }]);
    EventBus.$emit(LibraryEvents.Deleted, { ids });
    if (props.fileId === id) {
      emit('select', null);
    }
  } catch (error) {
    console.error(error);
    toast.error(
      t(($) => $.toolbar.interpretation.deleteFile, { ns: 'toolbar' }),
      {
        description: error instanceof Error ? error.message : undefined,
      },
    );
  }
}
</script>

<template>
  <slot v-if="!libraryAvailable" />
  <div
    v-else
    class="flex size-full flex-col gap-3 overflow-auto p-3 text-sm"
    data-editor-shortcuts="ignore"
  >
    <input
      ref="filePicker"
      type="file"
      class="hidden"
      multiple
      accept=".byzx,.byz,.json,application/json"
      @change="onFilesPicked"
    />

    <label class="flex flex-col gap-1 font-medium">
      {{ t(($) => $.toolbar.interpretation.file, { ns: 'toolbar' }) }}
      <select
        class="min-h-11 w-full rounded-md border bg-background px-2 text-foreground"
        :value="selected"
        @change="change"
      >
        <option value="">
          {{ t(($) => $.toolbar.interpretation.off, { ns: 'toolbar' }) }}
        </option>
        <option v-if="hasEmbedded" value="embedded">
          {{ t(($) => $.toolbar.interpretation.embedded, { ns: 'toolbar' }) }}
        </option>
        <option
          v-if="fileId && !files.some((f) => f.id === fileId)"
          :value="fileId"
          disabled
        >
          {{ t(($) => $.toolbar.interpretation.missing, { ns: 'toolbar' }) }}
        </option>
        <option v-for="file in files" :key="file.id" :value="file.id">
          {{ file.label }}
        </option>
      </select>
    </label>

    <p
      v-if="(failed && selected !== BASE_RULESET_ID) || missing"
      role="alert"
      class="text-destructive"
    >
      {{ t(($) => $.toolbar.interpretation.missing, { ns: 'toolbar' }) }}
    </p>
    <template v-else-if="currentFile">
      <p v-if="count != null">
        {{
          t(($) => $.toolbar.interpretation.summary, {
            ns: 'toolbar',
            number: count,
          })
        }}
      </p>
      <p v-if="invalidLines?.length" role="alert" class="text-destructive">
        {{
          t(($) => $.toolbar.interpretation.invalid, {
            ns: 'toolbar',
            lines: invalidLines.join(', '),
          })
        }}
      </p>
      <Button
        v-if="selected === BASE_RULESET_ID"
        variant="outline"
        class="min-h-10 whitespace-normal"
        @click="emit('create', true)"
      >
        <PhCopy data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.copyActive, { ns: 'toolbar' }) }}
      </Button>
      <Button
        v-else
        variant="outline"
        class="min-h-10"
        @click="emit('open', currentFile.id)"
      >
        <PhEquals data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.editFile, { ns: 'toolbar' }) }}
      </Button>
      <div class="flex flex-wrap gap-2">
        <Button
          v-if="selected !== BASE_RULESET_ID"
          variant="outline"
          class="min-h-10 flex-1"
          @click="promptRename"
        >
          <PhPencilSimple data-icon="inline-start" />
          {{ t(($) => $.toolbar.library.rename, { ns: 'toolbar' }) }}
        </Button>
        <Button
          variant="outline"
          class="min-h-10 flex-1"
          @click="exportSelected"
        >
          <PhDownloadSimple data-icon="inline-start" />
          {{ t(($) => $.toolbar.interpretation.export, { ns: 'toolbar' }) }}
        </Button>
        <Button
          v-if="selected !== BASE_RULESET_ID"
          variant="outline"
          class="min-h-10 text-destructive hover:text-destructive"
          @click="promptDelete"
        >
          <PhTrash data-icon="inline-start" />
          {{ t(($) => $.toolbar.library.delete, { ns: 'toolbar' }) }}
        </Button>
      </div>
    </template>
    <p v-else-if="!selected" class="text-muted-foreground">
      {{ t(($) => $.toolbar.interpretation.description, { ns: 'toolbar' }) }}
    </p>

    <div class="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        class="min-h-10 flex-1"
        @click="emit('create', false)"
      >
        <PhPlus data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.newFile, { ns: 'toolbar' }) }}
      </Button>
      <Button variant="secondary" class="min-h-10 flex-1" @click="pickFiles">
        <PhUploadSimple data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.import, { ns: 'toolbar' }) }}
      </Button>
    </div>

    <template v-if="selected === 'embedded'">
      <div class="flex flex-wrap gap-2">
        <Button
          variant="outline"
          class="min-h-10 flex-1 whitespace-normal"
          @click="emit('create', true)"
        >
          <PhCopy data-icon="inline-start" />
          {{ t(($) => $.toolbar.interpretation.copyActive, { ns: 'toolbar' }) }}
        </Button>
        <Button
          variant="outline"
          class="min-h-10"
          :disabled="!canExportEmbedded"
          @click="exportSelected"
        >
          <PhDownloadSimple data-icon="inline-start" />
          {{ t(($) => $.toolbar.interpretation.export, { ns: 'toolbar' }) }}
        </Button>
      </div>
      <div class="min-h-64 flex-1"><slot /></div>
    </template>

    <Dialog v-model:open="renameDialog.open">
      <DialogContent class="sm:max-w-sm" data-editor-shortcuts="ignore">
        <form class="grid gap-4" @submit.prevent="submitRename">
          <DialogHeader>
            <DialogTitle>
              {{
                t(($) => $.toolbar.interpretation.renameFile, { ns: 'toolbar' })
              }}
            </DialogTitle>
          </DialogHeader>
          <Input
            v-model="renameDialog.value"
            class="h-11 text-base"
            :aria-label="
              t(($) => $.toolbar.interpretation.renameFile, { ns: 'toolbar' })
            "
            autofocus
            @focus="($event.target as HTMLInputElement).select()"
          />
          <DialogFooter class="gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              @click="renameDialog.open = false"
            >
              {{ t(($) => $.toolbar.library.cancel, { ns: 'toolbar' }) }}
            </Button>
            <Button
              type="submit"
              size="lg"
              :disabled="!renameDialog.value.trim()"
            >
              {{ t(($) => $.toolbar.library.save, { ns: 'toolbar' }) }}
            </Button>
          </DialogFooter>
        </form>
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
              t(($) => $.toolbar.interpretation.deleteFileConfirm, {
                ns: 'toolbar',
              })
            }}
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
