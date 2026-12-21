import { ref } from 'vue';

import { isElectron } from '@/utils/isElectron';

// The home page with the score library. The browser, Android and iOS
// versions start on it; the desktop app works with files on disk instead.
export const libraryAvailable = !isElectron();

const visible = ref(libraryAvailable);

export function useLibraryHome() {
  return {
    visible,
    show() {
      visible.value = libraryAvailable;
    },
    hide() {
      visible.value = false;
    },
  };
}

// Events between the home page and the editor.
export const LibraryEvents = {
  // { id, name, data }: open a library score in the editor.
  Open: 'library-open',
  // { folderId }: create a new score in that folder and open it.
  New: 'library-new',
  // { id, name }: a library score was renamed.
  Renamed: 'library-renamed',
  // { ids }: library scores were deleted.
  Deleted: 'library-deleted',
} as const;

export interface LibraryOpenArgs {
  id: string;
  name: string;
  data: string;
}

export interface LibraryNewArgs {
  rulesetName?: string;
  folderId: string | null;
}
