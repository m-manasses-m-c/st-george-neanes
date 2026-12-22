<template>
  <input
    ref="filePicker"
    type="file"
    multiple
    accept=".byzx,.byz,.json,application/json"
    class="hidden"
    @change="importRules"
  />

  <!-- Phone: a list of rule cards; tapping one opens it full height. -->
  <div
    v-if="phone && !editingRule"
    class="interpretation-pane flex size-full min-h-0 flex-col gap-3 overflow-auto p-3"
  >
    <div class="flex gap-2">
      <Button type="button" class="h-11 flex-1" @click="addRule">
        <PhPlus data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.addRule, { ns: 'toolbar' }) }}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            type="button"
            variant="outline"
            size="icon"
            class="size-11"
            :aria-label="
              t(($) => $.toolbar.interpretation.moreActions, { ns: 'toolbar' })
            "
          >
            <PhDotsThreeVertical class="size-5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-56">
          <DropdownMenuItem
            :class="menuItemClass"
            @select="filePicker?.click()"
          >
            <PhUploadSimple />
            {{ t(($) => $.toolbar.interpretation.import, { ns: 'toolbar' }) }}
          </DropdownMenuItem>
          <DropdownMenuItem
            :class="menuItemClass"
            :disabled="!hasExportableRules"
            @select="exportRules"
          >
            <PhDownloadSimple />
            {{ t(($) => $.toolbar.interpretation.export, { ns: 'toolbar' }) }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <p v-if="importError" class="text-sm text-destructive" role="alert">
      {{ t(($) => $.toolbar.interpretation.importError, { ns: 'toolbar' }) }}
    </p>
    <p v-if="!rules.length" class="text-sm text-muted-foreground">
      {{ t(($) => $.toolbar.interpretation.empty, { ns: 'toolbar' }) }}
    </p>

    <ul class="flex flex-col gap-2">
      <li
        v-for="(rule, index) in rules"
        :key="rule.id"
        class="rule-card flex items-center gap-2 rounded-lg border ps-3"
        :class="{ 'opacity-60': !rule.enabled }"
      >
        <Switch
          :model-value="rule.enabled"
          :aria-label="
            t(($) => $.toolbar.interpretation.enabled, { ns: 'toolbar' })
          "
          @update:model-value="update(index, { enabled: $event === true })"
        />
        <button
          type="button"
          class="flex min-h-16 min-w-0 flex-1 items-center gap-2 py-2 pe-2 text-start"
          @click="openRule(rule)"
        >
          <span class="flex min-w-0 flex-1 flex-col gap-1">
            <span class="truncate text-sm font-medium">{{
              rule.name ||
              t(($) => $.toolbar.interpretation.namePlaceholder, {
                ns: 'toolbar',
              })
            }}</span>
            <span class="card-preview flex items-end gap-1 overflow-hidden">
              <template v-if="rule.written.length || rule.soundsLike.length">
                <SyllableNeumeBox
                  v-for="(sign, k) in rule.written"
                  :key="`w${k}`"
                  class="card-neume"
                  :note="toPreviewNote(sign)"
                  :page-setup="pageSetup"
                />
                <PhArrowRight
                  class="mx-1 size-4 shrink-0 self-center text-muted-foreground"
                  aria-hidden="true"
                />
                <SyllableNeumeBox
                  v-for="(sign, k) in rule.soundsLike"
                  :key="`s${k}`"
                  class="card-neume"
                  :note="toPreviewNote(sign)"
                  :page-setup="pageSetup"
                />
              </template>
              <span v-else class="text-xs text-muted-foreground">{{
                t(($) => $.toolbar.interpretation.noSigns, { ns: 'toolbar' })
              }}</span>
            </span>
          </span>
          <PhCaretRight
            class="size-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
      </li>
    </ul>
  </div>

  <!-- Phone: one rule, with a tab for each side. -->
  <div
    v-else-if="phone && editingRule"
    class="interpretation-pane flex size-full min-h-0 flex-col gap-2 p-2"
  >
    <div class="rule-header">
      <div class="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="size-11 shrink-0"
          :aria-label="
            t(($) => $.toolbar.interpretation.backToRules, { ns: 'toolbar' })
          "
          @click="closeRule"
        >
          <PhCaretLeft class="size-5" aria-hidden="true" />
        </Button>
        <Input
          class="h-11 min-w-0 flex-1"
          :model-value="editingRule.name"
          :placeholder="
            t(($) => $.toolbar.interpretation.namePlaceholder, {
              ns: 'toolbar',
            })
          "
          :aria-label="
            t(($) => $.toolbar.interpretation.name, { ns: 'toolbar' })
          "
          @update:model-value="update(editingIndex, { name: String($event) })"
        />
        <Switch
          class="mx-1"
          :model-value="editingRule.enabled"
          :aria-label="
            t(($) => $.toolbar.interpretation.enabled, { ns: 'toolbar' })
          "
          @update:model-value="
            update(editingIndex, { enabled: $event === true })
          "
        />
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="size-11 shrink-0"
              :aria-label="
                t(($) => $.toolbar.interpretation.moreActions, {
                  ns: 'toolbar',
                })
              "
            >
              <PhDotsThreeVertical class="size-5" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-64">
            <DropdownMenuItem
              :class="menuItemClass"
              :disabled="!selectionSigns.length"
              @select="
                update(editingIndex, { [phoneSide]: [...selectionSigns] })
              "
            >
              <PhSelection />
              {{
                t(($) => $.toolbar.interpretation.useSelectionHint, {
                  ns: 'toolbar',
                })
              }}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              :class="menuItemClass"
              :disabled="editingIndex === 0"
              @select="move(editingIndex, -1)"
            >
              <PhArrowUp />
              {{ t(($) => $.toolbar.interpretation.moveUp, { ns: 'toolbar' }) }}
            </DropdownMenuItem>
            <DropdownMenuItem
              :class="menuItemClass"
              :disabled="editingIndex === rules.length - 1"
              @select="move(editingIndex, 1)"
            >
              <PhArrowDown />
              {{
                t(($) => $.toolbar.interpretation.moveDown, { ns: 'toolbar' })
              }}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              :class="menuItemClass"
              variant="destructive"
              @select="remove(editingIndex)"
            >
              <PhTrashSimple />
              {{ t(($) => $.toolbar.interpretation.delete, { ns: 'toolbar' }) }}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div class="side-tabs" role="tablist">
        <button
          v-for="side in sides"
          :key="side"
          type="button"
          role="tab"
          :aria-selected="phoneSide === side"
          @click="phoneSide = side"
        >
          {{ sideLabel(side) }}
          <span class="side-count">{{ editingRule[side].length }}</span>
        </button>
      </div>
    </div>

    <InterpretationSignEditor
      :key="`${editingRule.id}-${phoneSide}`"
      class="min-h-0 flex-1"
      phone
      active
      :signs="editingRule[phoneSide]"
      :page-setup="pageSetup"
      :neume-keyboard="neumeKeyboard"
      :label="`${editingRule.name}: ${sideLabel(phoneSide)}`"
      @update:signs="update(editingIndex, { [phoneSide]: $event })"
    />
  </div>

  <div
    v-else
    class="interpretation-pane flex size-full min-h-0 flex-col gap-3 overflow-auto p-3"
  >
    <p class="text-sm text-muted-foreground">
      {{ t(($) => $.toolbar.interpretation.description, { ns: 'toolbar' }) }}
    </p>

    <div class="flex flex-wrap gap-2">
      <Button type="button" @click="addRule">
        <PhPlus data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.addRule, { ns: 'toolbar' }) }}
      </Button>
      <Button type="button" variant="secondary" @click="filePicker?.click()">
        <PhUploadSimple data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.import, { ns: 'toolbar' }) }}
      </Button>
      <Button
        type="button"
        variant="secondary"
        :disabled="!hasExportableRules"
        @click="exportRules"
      >
        <PhDownloadSimple data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.export, { ns: 'toolbar' }) }}
      </Button>
    </div>

    <p v-if="importError" class="text-sm text-destructive" role="alert">
      {{ t(($) => $.toolbar.interpretation.importError, { ns: 'toolbar' }) }}
    </p>

    <p v-if="!rules.length" class="text-sm text-muted-foreground">
      {{ t(($) => $.toolbar.interpretation.empty, { ns: 'toolbar' }) }}
    </p>

    <ol class="flex flex-col gap-3">
      <li
        v-for="(rule, index) in rules"
        :key="rule.id"
        class="rule flex flex-col gap-2 rounded-md border p-2"
        :class="{ 'opacity-60': !rule.enabled }"
      >
        <div class="flex items-center gap-2">
          <Switch
            :id="`interpretation-enabled-${rule.id}`"
            :model-value="rule.enabled"
            :aria-label="
              t(($) => $.toolbar.interpretation.enabled, { ns: 'toolbar' })
            "
            @update:model-value="update(index, { enabled: $event === true })"
          />
          <Input
            class="h-9 flex-1"
            :model-value="rule.name"
            :placeholder="
              t(($) => $.toolbar.interpretation.namePlaceholder, {
                ns: 'toolbar',
              })
            "
            :aria-label="
              t(($) => $.toolbar.interpretation.name, { ns: 'toolbar' })
            "
            @update:model-value="update(index, { name: String($event) })"
          />
          <Button
            size="icon"
            variant="ghost"
            class="touch-target"
            :disabled="index === 0"
            :title="
              t(($) => $.toolbar.interpretation.moveUp, { ns: 'toolbar' })
            "
            :aria-label="
              t(($) => $.toolbar.interpretation.moveUp, { ns: 'toolbar' })
            "
            @click="move(index, -1)"
          >
            <PhArrowUp class="size-4" aria-hidden="true" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            class="touch-target"
            :disabled="index === rules.length - 1"
            :title="
              t(($) => $.toolbar.interpretation.moveDown, { ns: 'toolbar' })
            "
            :aria-label="
              t(($) => $.toolbar.interpretation.moveDown, { ns: 'toolbar' })
            "
            @click="move(index, 1)"
          >
            <PhArrowDown class="size-4" aria-hidden="true" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            class="touch-target"
            :title="
              t(($) => $.toolbar.interpretation.delete, { ns: 'toolbar' })
            "
            :aria-label="
              t(($) => $.toolbar.interpretation.delete, { ns: 'toolbar' })
            "
            @click="remove(index)"
          >
            <PhTrashSimple class="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div v-for="side in sides" :key="side" class="side flex flex-col gap-1">
          <div class="flex items-center gap-2">
            <span class="side-label flex-1 text-xs font-medium">{{
              sideLabel(side)
            }}</span>
            <Button
              type="button"
              size="sm"
              :variant="isActive(rule, side) ? 'default' : 'outline'"
              @click="toggleActive(rule, side)"
            >
              <PhKeyboard data-icon="inline-start" />
              {{
                isActive(rule, side)
                  ? t(($) => $.toolbar.interpretation.doneTyping, {
                      ns: 'toolbar',
                    })
                  : t(($) => $.toolbar.interpretation.typeNeumes, {
                      ns: 'toolbar',
                    })
              }}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              :disabled="!selectionSigns.length"
              :title="
                t(($) => $.toolbar.interpretation.useSelectionHint, {
                  ns: 'toolbar',
                })
              "
              @click="update(index, { [side]: [...selectionSigns] })"
            >
              <PhSelection data-icon="inline-start" />
              {{
                t(($) => $.toolbar.interpretation.useSelection, {
                  ns: 'toolbar',
                })
              }}
            </Button>
          </div>
          <InterpretationSignEditor
            :signs="rule[side]"
            :page-setup="pageSetup"
            :neume-keyboard="neumeKeyboard"
            :active="isActive(rule, side)"
            :label="`${rule.name}: ${sideLabel(side)}`"
            @activate="activate(rule, side)"
            @update:signs="update(index, { [side]: $event })"
          />
        </div>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
import {
  PhArrowDown,
  PhArrowRight,
  PhArrowUp,
  PhCaretLeft,
  PhCaretRight,
  PhDotsThreeVertical,
  PhDownloadSimple,
  PhKeyboard,
  PhPlus,
  PhSelection,
  PhTrashSimple,
  PhUploadSimple,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';

import InterpretationSignEditor from '@/components/InterpretationSignEditor.vue';
import SyllableNeumeBox from '@/components/NeumeBoxSyllable.vue';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { usePhoneLayout } from '@/composables/usePhoneLayout';
import type { PageSetup } from '@/models/PageSetup';
import type {
  InterpretationRule,
  InterpretationSign,
} from '@/services/audio/Interpretation';
import {
  createInterpretationRule,
  toPreviewNote,
} from '@/services/audio/Interpretation';
import {
  exportRulesetBlob,
  parseImportedRulesetFile,
} from '@/services/audio/RulesetExchange';
import type { NeumeKeyboard } from '@/services/NeumeKeyboard';
import { downloadFile } from '@/utils/downloadFile';

const props = defineProps<{
  rules: InterpretationRule[];
  pageSetup: PageSetup;
  selectionSigns: InterpretationSign[];
  neumeKeyboard: NeumeKeyboard;
  exportName?: string;
}>();

const emit = defineEmits<{
  'update:rules': [rules: InterpretationRule[]];
  /** On phones, whether a rule is open and the pane needs more room. */
  'editing-change': [editing: boolean];
}>();

const { t } = useTranslation();

const sides = ['written', 'soundsLike'] as const;
type Side = (typeof sides)[number];

// The one side of one rule that typing and the neume palette go to.
const activeSide = ref<{ id: string; side: Side } | null>(null);

function sideLabel(side: Side) {
  return side === 'written'
    ? t(($) => $.toolbar.interpretation.written, { ns: 'toolbar' })
    : t(($) => $.toolbar.interpretation.soundsLike, { ns: 'toolbar' });
}

function isActive(rule: InterpretationRule, side: Side) {
  return activeSide.value?.id === rule.id && activeSide.value.side === side;
}

function activate(rule: InterpretationRule, side: Side) {
  activeSide.value = { id: rule.id, side };
}

function toggleActive(rule: InterpretationRule, side: Side) {
  activeSide.value = isActive(rule, side) ? null : { id: rule.id, side };
}

// Phone layout: the rule being edited, and which of its sides is shown.
const phone = usePhoneLayout();
const editingId = ref<string | null>(null);
const phoneSide = ref<Side>('written');
const menuItemClass = 'min-h-11 gap-3 text-sm';

const editingIndex = computed(() =>
  props.rules.findIndex((rule) => rule.id === editingId.value),
);
const editingRule = computed(() => props.rules[editingIndex.value] ?? null);

function openRule(rule: InterpretationRule, side: Side = 'written') {
  editingId.value = rule.id;
  phoneSide.value = side;
}

function closeRule() {
  editingId.value = null;
}

watch(
  () => phone.value && editingRule.value != null,
  (editing) => emit('editing-change', editing),
  { immediate: true },
);

const filePicker = ref<HTMLInputElement | null>(null);
const importError = ref(false);
const hasExportableRules = computed(() =>
  props.rules.some(
    (rule) =>
      rule.enabled && rule.written.length > 0 && rule.soundsLike.length > 0,
  ),
);

function addRule() {
  const name = t(($) => $.toolbar.interpretation.defaultName, {
    ns: 'toolbar',
    number: props.rules.length + 1,
  });
  // A new rule starts empty, ready for typing its written neumes.
  const rule = createInterpretationRule(name);
  emit('update:rules', [...props.rules, rule]);
  activeSide.value = { id: rule.id, side: 'written' };
  if (phone.value) {
    openRule(rule);
  }
}

function update(index: number, values: Partial<InterpretationRule>) {
  emit(
    'update:rules',
    props.rules.map((rule, i) => (i === index ? { ...rule, ...values } : rule)),
  );
}

function move(index: number, delta: number) {
  const rules = [...props.rules];
  const [rule] = rules.splice(index, 1);
  rules.splice(index + delta, 0, rule);
  emit('update:rules', rules);
}

function remove(index: number) {
  emit(
    'update:rules',
    props.rules.filter((_, i) => i !== index),
  );
}

async function exportRules() {
  if (!hasExportableRules.value) {
    return;
  }
  try {
    const name =
      props.exportName?.trim() ||
      t(($) => $.toolbar.interpretation.file, { ns: 'toolbar' });
    const { blob, fileName } = exportRulesetBlob(props.rules, name);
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

async function importRules(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (files.length === 0) {
    return;
  }
  const imported: InterpretationRule[] = [];
  let hadError = false;
  for (const file of files) {
    try {
      const parsed = await parseImportedRulesetFile(file);
      if (parsed.rules.length === 0) {
        hadError = true;
        continue;
      }
      const labeled = parsed.rules.map((rule) => ({
        ...rule,
        name:
          /^\d+$/.test(rule.name) && parsed.name
            ? `${parsed.name} (${rule.name})`
            : rule.name,
      }));
      imported.push(...labeled);
    } catch {
      hadError = true;
    }
  }
  importError.value = hadError;
  if (imported.length > 0) {
    emit('update:rules', [...props.rules, ...imported]);
    toast.success(
      t(($) => $.toolbar.interpretation.imported, { ns: 'toolbar' }),
    );
  }
}
</script>

<style scoped>
.card-preview {
  min-height: 2rem;
}

.card-neume {
  --zoom: 0.9;
  flex-shrink: 0;
}

.rule-header {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  gap: 0.5rem;
}

/* Phone held sideways: name and side tabs share one row to save height. */
@media (max-height: 520px) {
  .rule-header {
    flex-direction: row;
    align-items: center;
  }

  .rule-header > * {
    flex: 1 1 0;
    min-width: 0;
  }
}

.side-tabs {
  display: flex;
  flex-shrink: 0;
  gap: 2px;
  padding: 2px;
  border-radius: 10px;
  background: var(--muted);
}

.side-tabs button {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-height: 40px;
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--muted-foreground);
}

.side-tabs button[aria-selected='true'] {
  background: var(--background);
  color: var(--foreground);
  box-shadow: 0 1px 2px rgb(0 0 0 / 12%);
}

.side-count {
  min-width: 1.25rem;
  padding: 0 0.375rem;
  border-radius: 999px;
  background: var(--primary);
  color: var(--primary-foreground);
  font-size: 0.75rem;
  line-height: 1.25rem;
}

@media (pointer: coarse) {
  .touch-target {
    min-width: 44px;
    min-height: 44px;
  }
}
</style>
