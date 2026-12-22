<script setup lang="ts">
import { computed, inject } from 'vue';

import { Kbd, KbdGroup } from '@/components/ui/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { signNameQueryKey } from '@/injectionKeys';
import { matchesName } from '@/utils/matchesName';

import type { AppTooltipValue } from './AppTooltip.types';

const props = defineProps<{
  tooltip?: AppTooltipValue;
  // Names of the choices this button offers, which a search also finds.
  otherNames?: string[];
}>();

const shortcutKeyGlyphs: Record<string, string> = {
  alt: '⌥',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  backspace: '⌫',
  capslock: '⇪',
  cmd: '⌘',
  command: '⌘',
  control: '⌃',
  ctrl: '⌃',
  delete: '⌦',
  del: '⌦',
  down: '↓',
  enter: '↵',
  esc: '⎋',
  escape: '⎋',
  left: '←',
  meta: '⌘',
  option: '⌥',
  return: '↵',
  right: '→',
  shift: '⇧',
  tab: '⇥',
  up: '↑',
};

// While a search surrounds this button, only a matching name stays visible.
const nameQuery = inject(signNameQueryKey, undefined);
const matchesSearch = computed(
  () =>
    !nameQuery?.value ||
    (tooltipDetails.value != null &&
      [tooltipDetails.value.label, ...(props.otherNames ?? [])].some((name) =>
        matchesName(name, nameQuery.value),
      )),
);

const tooltipDetails = computed(() => {
  const tooltip = props.tooltip;

  if (tooltip == null) {
    return undefined;
  }

  const label = typeof tooltip === 'string' ? tooltip : tooltip.label;
  const shortcutKeys =
    typeof tooltip === 'string' ? [] : (tooltip.shortcut ?? []);
  const shortcut = shortcutKeys.join(' + ');

  return {
    label,
    shortcutDisplayKeys: shortcutKeys.map((key) =>
      getShortcutKeyDisplayText(key),
    ),
    ariaLabel: shortcut ? `${label} (${shortcut})` : label,
  };
});

function getShortcutKeyDisplayText(key: string) {
  return shortcutKeyGlyphs[key.replace(/\s+/g, '').toLowerCase()] ?? key;
}
</script>

<template>
  <Tooltip v-if="matchesSearch" :disabled="!tooltip">
    <!-- data-name is what pressing and holding a button shows on a phone. -->
    <TooltipTrigger
      as-child
      :aria-label="tooltipDetails?.ariaLabel"
      :data-name="tooltipDetails?.label"
    >
      <!--
        The default slot must have exactly one root element: it is forwarded to
        TooltipTrigger via as-child, which merges trigger props/behavior onto the
        first element only. The ariaLabel slot prop is available for wrappers
        that need to label a nested control.
      -->
      <slot v-bind="{ ariaLabel: tooltipDetails?.ariaLabel }" />
    </TooltipTrigger>
    <TooltipContent
      v-if="tooltipDetails"
      class="inline-block text-left whitespace-normal"
    >
      <span>{{ tooltipDetails.label }}</span>
      <span v-if="tooltipDetails.shortcutDisplayKeys.length > 0" class="ml-1">
        <span>(</span>
        <KbdGroup>
          <template
            v-for="(key, index) in tooltipDetails.shortcutDisplayKeys"
            :key="index"
          >
            <span v-if="index > 0">+</span>
            <Kbd>{{ key }}</Kbd>
          </template>
        </KbdGroup>
        <span>)</span>
      </span>
    </TooltipContent>
  </Tooltip>
</template>
