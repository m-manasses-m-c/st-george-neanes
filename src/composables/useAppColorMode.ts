import { useColorMode } from '@vueuse/core';

// The app is white and red unless the user picks Dark or System in
// Preferences. The storage key is new so that browsers which stored the old
// default (follow the system) also start out light.
export function useAppColorMode() {
  return useColorMode({
    initialValue: 'light',
    storageKey: 'st-george-color-mode',
  });
}
