<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <button
        type="button"
        class="item-menu"
        :aria-label="label"
        :title="label"
      >
        <PhDotsThreeVertical weight="bold" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="min-w-52">
      <template v-for="(action, index) in actions" :key="action.label">
        <DropdownMenuSeparator v-if="action.destructive && index > 0" />
        <DropdownMenuItem
          :class="itemClass"
          :variant="action.destructive ? 'destructive' : 'default'"
          @select="action.run()"
        >
          <component :is="action.icon" />{{ action.label }}
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<script setup lang="ts">
import { PhDotsThreeVertical } from '@phosphor-icons/vue';

import type { LibraryItemAction } from '@/components/library/libraryItemAction';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

defineProps<{
  label: string;
  itemClass: string;
  actions: LibraryItemAction[];
}>();
</script>

<style scoped>
.item-menu {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 2.75rem;
  height: 2.75rem;
  margin-inline-end: 0.25rem;
  border-radius: 999px;
  color: var(--muted-foreground);
}

.item-menu:hover,
.item-menu:focus-visible,
.item-menu[aria-expanded='true'] {
  background: var(--muted);
  color: var(--foreground);
}

.item-menu :deep(svg) {
  width: 1.3rem;
  height: 1.3rem;
}
</style>
