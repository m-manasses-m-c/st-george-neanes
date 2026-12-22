<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core';
import { useTranslation } from 'i18next-vue';
import { computed, nextTick, provide, useTemplateRef, watch } from 'vue';

import {
  allPhoneNeumes,
  neumeText,
  phoneNeumeGroups,
} from '@/components/neumeGroups';
import NeumeSelector from '@/components/NeumeSelector.vue';
import { signNameQueryKey } from '@/injectionKeys';
import { getQuantitativeNeumeLabelSelector } from '@/models/NeumeI18nMappings';
import type { GorgonNeume, QuantitativeNeume } from '@/models/Neumes';
import type { PageSetup } from '@/models/PageSetup';
import type { NeumeKeyboard } from '@/services/NeumeKeyboard';
import { matchesName } from '@/utils/matchesName';

import type { PhoneMarkGroup, PhoneSignGroup } from './phoneTab';

const MAX_RECENT = 8;
const groups = ['common', 'up', 'down', 'time', 'fthora', 'more'] as const;

defineProps<{
  pageSetup: PageSetup;
  neumeKeyboard: NeumeKeyboard;
  // Whether a neume is selected, which the added signs apply to.
  hasNeume: boolean;
  // Whether something other than a neume is selected that has its own tools.
  hasOtherTools: boolean;
}>();
const group = defineModel<PhoneSignGroup>('group', { required: true });
const showOtherTools = defineModel<boolean>('showOtherTools', {
  required: true,
});
const query = defineModel<string>('query', { required: true });
const emit = defineEmits<{
  'select-neume': [
    neume: QuantitativeNeume,
    secondaryGorgon?: GorgonNeume | null,
  ];
}>();
defineSlots<{
  // The signs that can be added to the selected neume, or one group of them.
  marks(props: { group?: PhoneMarkGroup }): unknown;
  // The tools for a selected element that is not a neume.
  tools(): unknown;
}>();

const { t } = useTranslation();
const search = computed(() => query.value.trim());
provide(signNameQueryKey, search);

const neumeName = (neume: QuantitativeNeume) =>
  t(getQuantitativeNeumeLabelSelector(neume), { ns: 'model' });
const foundNeumes = computed(() =>
  allPhoneNeumes.filter((neume) => matchesName(neumeName(neume), search.value)),
);

interface RecentNeume {
  neume: QuantitativeNeume;
  gorgon: GorgonNeume | null;
}
const stored = useLocalStorage<RecentNeume[]>('st-george-recent-neumes', []);
// Read once, when the sheet opens, so the buttons do not move under the
// finger. Skips anything a later version of the app may have stored.
const recent = stored.value.filter(({ neume }) =>
  allPhoneNeumes.includes(neume),
);

function select(neume: QuantitativeNeume, gorgon: GorgonNeume | null = null) {
  stored.value = [
    { neume, gorgon },
    ...stored.value.filter(
      (item) => item.neume !== neume || item.gorgon !== gorgon,
    ),
  ].slice(0, MAX_RECENT);
  emit('select-neume', neume, gorgon);
}

const chips = useTemplateRef<HTMLElement>('chips');
watch(
  [group, showOtherTools],
  async () => {
    await nextTick();
    chips.value
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  },
  { immediate: true },
);

function pickGroup(id: PhoneSignGroup) {
  showOtherTools.value = false;
  group.value = id;
}
</script>

<template>
  <div class="palette">
    <div v-if="!search" ref="chips" class="chips" role="tablist">
      <button
        v-if="hasOtherTools"
        type="button"
        role="tab"
        :aria-selected="showOtherTools"
        @click="showOtherTools = true"
      >
        {{ $t(($) => $.toolbar.phone.selected, { ns: 'toolbar' }) }}
      </button>
      <button
        v-for="id in groups"
        :key="id"
        type="button"
        role="tab"
        :aria-selected="group === id && !(hasOtherTools && showOtherTools)"
        @click="pickGroup(id)"
      >
        {{ $t(($) => $.toolbar.phone[id], { ns: 'toolbar' }) }}
      </button>
    </div>
    <div class="signs">
      <template v-if="search">
        <div v-if="foundNeumes.length" class="grid-part">
          <NeumeSelector
            :neumes="foundNeumes"
            :page-setup="pageSetup"
            :neume-keyboard="neumeKeyboard"
            @select-quantitative-neume="select"
          />
        </div>
        <div v-if="hasNeume" class="marks found">
          <slot name="marks" />
        </div>
        <p v-if="!foundNeumes.length" class="hint no-signs">
          {{ $t(($) => $.toolbar.phone.noSigns, { ns: 'toolbar' }) }}
        </p>
      </template>
      <div v-else-if="hasOtherTools && showOtherTools" class="marks">
        <slot name="tools" />
      </div>
      <template
        v-else-if="group === 'common' || group === 'up' || group === 'down'"
      >
        <template v-if="group === 'common' && recent.length">
          <h3>{{ $t(($) => $.toolbar.phone.recent, { ns: 'toolbar' }) }}</h3>
          <div class="recent">
            <button
              v-for="item in recent"
              :key="`${item.neume}-${item.gorgon}`"
              type="button"
              :aria-label="neumeName(item.neume)"
              :data-name="neumeName(item.neume)"
              :style="{ fontFamily: pageSetup.neumeDefaultFontFamily }"
              @click="select(item.neume, item.gorgon)"
            >
              {{ neumeText(item.neume, item.gorgon) }}
            </button>
          </div>
          <h3>{{ $t(($) => $.toolbar.phone.common, { ns: 'toolbar' }) }}</h3>
        </template>
        <div class="grid-part">
          <NeumeSelector
            :neumes="phoneNeumeGroups[group]"
            :page-setup="pageSetup"
            :neume-keyboard="neumeKeyboard"
            @select-quantitative-neume="select"
          />
        </div>
      </template>
      <div v-else-if="hasNeume" class="marks">
        <slot name="marks" :group="group" />
      </div>
      <p v-else class="hint">
        {{ $t(($) => $.toolbar.phone.selectHint, { ns: 'toolbar' }) }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.palette {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
}
.chips {
  display: flex;
  flex: none;
  gap: 6px;
  padding: 0 12px 6px;
  overflow-x: auto;
  scrollbar-width: none;
}
.chips button {
  flex: 1 0 auto;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 0.875rem;
  font-weight: 500;
  white-space: nowrap;
  background: var(--muted);
}
.chips button[aria-selected='true'] {
  color: var(--primary-foreground);
  background: var(--primary);
}
.signs {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.grid-part {
  padding: 0 12px 8px;
}
h3 {
  padding: 2px 16px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--muted-foreground);
}
.recent {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 0 12px 4px;
}
.recent button {
  min-width: 48px;
  height: 48px;
  padding: 0 4px;
  border: 1px solid var(--border);
  border-radius: 10px;
  font-size: 1.6rem;
  line-height: 1.25;
  white-space: nowrap;
}
.recent button:active {
  background: var(--muted);
}
.marks :deep([data-slot='toolbar-separator']),
.found :deep(.chrome-toolbar-label) {
  display: none;
}
/* Signs that do not match are not rendered, so only then is this true. */
.found:has([data-name]) + .no-signs {
  display: none;
}
.hint {
  padding: 24px 16px;
  text-align: center;
  font-size: 0.875rem;
  color: var(--muted-foreground);
}
@media (max-height: 520px) {
  .chips button {
    min-height: 36px;
    padding: 0 10px;
  }
}
</style>
