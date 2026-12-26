import source from '@/assets/st-george-base.byzx?raw';
import { Score } from '@/models/Score';
import { SaveService } from '@/services/SaveService';

// Library document IDs are local to a device. The built-in ID must resolve
// identically on a fresh installation and in scores moved between devices.
export const BASE_RULESET_ID = 'builtin:st-george-base';
export const BASE_RULESET_NAME = "St. George's Parish Base";

// Only new documents opt in. Deserializing older scores must retain their
// embedded rules or lack of interpretation.
export function createNewLibraryScore() {
  const score = new Score();
  score.interpretationFileId = BASE_RULESET_ID;
  return score;
}

// Each editable copy owns its elements and does not mutate the bundled file.
export function loadBaseRuleset() {
  return SaveService.LoadScoreFromJson(JSON.parse(source));
}
