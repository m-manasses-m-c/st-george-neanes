import { computed, shallowRef, watch } from 'vue';

import type { Score } from '@/models/Score';
import { BASE_RULESET_ID, loadBaseRuleset } from '@/services/audio/BaseRuleset';
import { compileRuleset } from '@/services/audio/Ruleset';
import { readDocument } from '@/services/library/LibraryStore';
import { SaveService } from '@/services/SaveService';

// Prefer open documents, including edits still waiting for autosave. Once
// closed, the selected file is loaded even if the pane is hidden.
export function useRuleset(
  current: () => Score,
  findOpen: (id: string) => Score | undefined,
) {
  const target = computed(() => {
    const score = current();
    if (score.isRuleset) {
      return score;
    }
    const id = score.interpretationFileId;
    if (id === BASE_RULESET_ID) {
      return loadBaseRuleset();
    }
    return id ? (findOpen(id) ?? id) : null;
  });
  const stored = shallowRef<Score | null>(null);
  const missing = shallowRef(false);
  let pending: Promise<void> | undefined;
  const revision = shallowRef(0);
  function invalidate(ids: string[]) {
    const id = current().interpretationFileId;
    if (id && ids.includes(id)) {
      revision.value++;
    }
  }
  watch(
    [target, revision],
    ([source], _, onCleanup) => {
      stored.value = null;
      missing.value = false;
      pending = undefined;
      if (typeof source !== 'string') {
        return;
      }
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      pending = readDocument(source)
        .then((data) => {
          if (cancelled) {
            return;
          }
          const file = SaveService.LoadScoreFromJson(JSON.parse(data));
          if (file.isRuleset) {
            stored.value = file;
          } else {
            missing.value = true;
          }
        })
        .catch(() => {
          if (!cancelled) {
            missing.value = true;
          }
        });
    },
    { immediate: true, flush: 'sync' },
  );

  const compiled = computed(() => {
    const source = target.value;
    const file = typeof source === 'string' ? stored.value : source;
    return file?.isRuleset ? compileRuleset(file.staff.elements) : null;
  });

  function playbackRules() {
    const score = current();
    if (score.isRuleset) {
      return [];
    }
    if (score.interpretationFileId === undefined) {
      return score.interpretationRules;
    }
    return compiled.value?.rules ?? [];
  }
  return {
    compiled,
    missing,
    playbackRules,
    loading: () => pending,
    invalidate,
  };
}
