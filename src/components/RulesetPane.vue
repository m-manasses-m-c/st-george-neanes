<script setup lang="ts">
import { useTranslation } from 'i18next-vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { Button } from '@/components/ui/button';
import { libraryAvailable } from '@/composables/useLibraryHome';
import { listLibrary, onLibraryChange } from '@/services/library/LibraryStore';
import { compareNames, folderPath } from '@/services/library/LibraryTree';

const props = defineProps<{
  fileId?: string | null;
  hasEmbedded: boolean;
  missing: boolean;
  count?: number;
  invalidLines?: number[];
}>();
const emit = defineEmits<{
  select: [id: string | null | undefined];
  open: [id: string];
  create: [copyActive: boolean];
}>();
const { t } = useTranslation();
const files = ref<{ id: string; label: string }[]>([]);
const failed = ref(false);
const selected = computed(() =>
  props.fileId === undefined && props.hasEmbedded
    ? 'embedded'
    : (props.fileId ?? ''),
);
async function refresh() {
  if (!libraryAvailable) {
    return;
  }
  try {
    const { documents, folders } = await listLibrary();
    files.value = documents
      .filter((d) => d.isRuleset)
      .map((d) => ({
        id: d.id,
        label: [
          ...folderPath(folders, d.folderId).map((folder) => folder.name),
          d.name,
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
</script>

<template>
  <slot v-if="!libraryAvailable" />
  <div
    v-else
    class="flex size-full flex-col gap-3 overflow-auto p-3 text-sm"
    data-editor-shortcuts="ignore"
  >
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
    <p v-if="failed || missing" role="alert" class="text-destructive">
      {{ t(($) => $.toolbar.interpretation.missing, { ns: 'toolbar' }) }}
    </p>
    <template v-else-if="fileId">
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
        variant="outline"
        class="min-h-10"
        @click="emit('open', fileId)"
        >{{
          t(($) => $.toolbar.interpretation.editFile, { ns: 'toolbar' })
        }}</Button
      >
    </template>
    <p v-else-if="!selected" class="text-muted-foreground">
      {{ t(($) => $.toolbar.interpretation.description, { ns: 'toolbar' }) }}
    </p>
    <Button
      variant="secondary"
      class="min-h-10"
      @click="emit('create', false)"
      >{{
        t(($) => $.toolbar.interpretation.newFile, { ns: 'toolbar' })
      }}</Button
    >
    <Button
      v-if="selected === 'embedded'"
      variant="outline"
      class="min-h-10 whitespace-normal"
      @click="emit('create', true)"
      >{{
        t(($) => $.toolbar.interpretation.copyActive, { ns: 'toolbar' })
      }}</Button
    >
    <div v-if="selected === 'embedded'" class="min-h-64 flex-1"><slot /></div>
  </div>
</template>
