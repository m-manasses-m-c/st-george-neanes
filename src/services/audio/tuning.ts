export const defaultFrequencyVou = 440;
const legacyDefaultFrequencyDi = 196;

// Vou to Ga is the third diatonic interval. Ga to Di is the separating tone.
function diRatio(intervals = [12, 10, 8]) {
  return 2 ** ((intervals[2] + 12) / 72);
}

export function diFromVou(frequencyVou: number, intervals: number[]) {
  return frequencyVou * diRatio(intervals);
}

export function readFrequencyVou({
  frequencyVou,
  frequencyDi,
  diatonicIntervals,
}: {
  frequencyVou?: number;
  frequencyDi?: number;
  diatonicIntervals?: number[];
}) {
  if (
    frequencyVou != null &&
    frequencyVou > 0 &&
    Number.isFinite(frequencyVou)
  ) {
    return frequencyVou;
  }
  if (
    frequencyDi != null &&
    frequencyDi !== legacyDefaultFrequencyDi &&
    frequencyDi > 0 &&
    Number.isFinite(frequencyDi)
  ) {
    return frequencyDi / diRatio(diatonicIntervals);
  }
}
