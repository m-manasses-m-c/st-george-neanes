import type { Component } from 'vue';

export interface LibraryItemAction {
  label: string;
  icon: Component;
  destructive?: boolean;
  run: () => void;
}
