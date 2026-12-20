<template>
  <div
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
        :disabled="!rules.length"
        @click="exportRules"
      >
        <PhDownloadSimple data-icon="inline-start" />
        {{ t(($) => $.toolbar.interpretation.export, { ns: 'toolbar' }) }}
      </Button>
      <input
        ref="filePicker"
        type="file"
        accept=".json,application/json"
        class="hidden"
        @change="importRules"
      />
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
  PhArrowUp,
  PhDownloadSimple,
  PhKeyboard,
  PhPlus,
  PhSelection,
  PhTrashSimple,
  PhUploadSimple,
} from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { ref } from 'vue';

import InterpretationSignEditor from '@/components/InterpretationSignEditor.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { PageSetup } from '@/models/PageSetup';
import type {
  InterpretationRule,
  InterpretationSign,
} from '@/services/audio/Interpretation';
import {
  createInterpretationRule,
  parseInterpretationFile,
  serializeInterpretationFile,
} from '@/services/audio/Interpretation';
import type { NeumeKeyboard } from '@/services/NeumeKeyboard';

const props = defineProps<{
  rules: InterpretationRule[];
  pageSetup: PageSetup;
  selectionSigns: InterpretationSign[];
  neumeKeyboard: NeumeKeyboard;
}>();

const emit = defineEmits<{
  'update:rules': [rules: InterpretationRule[]];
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
const filePicker = ref<HTMLInputElement | null>(null);
const importError = ref(false);

function addRule() {
  const name = t(($) => $.toolbar.interpretation.defaultName, {
    ns: 'toolbar',
    number: props.rules.length + 1,
  });
  // A new rule starts empty, ready for typing its written neumes.
  const rule = createInterpretationRule(name);
  emit('update:rules', [...props.rules, rule]);
  activeSide.value = { id: rule.id, side: 'written' };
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

function exportRules() {
  const blob = new Blob([serializeInterpretationFile(props.rules)], {
    type: 'application/json',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'interpretation.json';
  link.click();
  URL.revokeObjectURL(link.href);
}

async function importRules(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  try {
    const imported = parseInterpretationFile(await file.text());
    importError.value = false;
    emit('update:rules', [...props.rules, ...imported]);
  } catch {
    importError.value = true;
  }
}
</script>

<style scoped>
@media (pointer: coarse) {
  .touch-target {
    min-width: 44px;
    min-height: 44px;
  }
}
</style>
