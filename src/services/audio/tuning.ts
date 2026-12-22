export const defaultFrequencyNi = 220;
// Saved by earlier versions for scores and preferences that were never tuned.
const formerDefaultFrequencyVou = 440;
const legacyDefaultFrequencyDi = 196;

// The first diatonic tetrachord runs from Ni to Ga.
const standardIntervals = [12, 10, 8];

function vouRatio(intervals = standardIntervals) {
  return 2 ** ((intervals[0] + intervals[1]) / 72);
}

// Ga to Di is the separating tone.
function diRatio(intervals = standardIntervals) {
  return 2 ** ((intervals[0] + intervals[1] + intervals[2] + 12) / 72);
}

export function diFromNi(frequencyNi: number, intervals: number[]) {
  return frequencyNi * diRatio(intervals);
}

function isFrequency(value?: number): value is number {
  return value != null && value > 0 && Number.isFinite(value);
}

export interface SavedTuning {
  frequencyNi?: number;
  frequencyVou?: number;
  frequencyDi?: number;
  diatonicIntervals?: number[];
}

// Converts tunings saved by Vou or Di without changing how they sound. Former
// defaults return undefined, so they follow the current default.
export function readFrequencyNi({
  frequencyNi,
  frequencyVou,
  frequencyDi,
  diatonicIntervals,
}: SavedTuning) {
  if (isFrequency(frequencyNi)) {
    return frequencyNi;
  }
  if (isFrequency(frequencyVou)) {
    return frequencyVou === formerDefaultFrequencyVou
      ? undefined
      : frequencyVou / vouRatio(diatonicIntervals);
  }
  if (isFrequency(frequencyDi) && frequencyDi !== legacyDefaultFrequencyDi) {
    return frequencyDi / diRatio(diatonicIntervals);
  }
}
