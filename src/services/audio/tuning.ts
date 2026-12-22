// The notes a tuning can start from, going up from Ni.
export const TUNING_NOTES = [
  'ni',
  'pa',
  'vou',
  'ga',
  'di',
  'ke',
  'zoHigh',
] as const;

export type TuningNote = (typeof TUNING_NOTES)[number];

// The tuning note keeps its frequency, and every other note follows from it
// through the diatonic scale.
export interface Tuning {
  readonly note: TuningNote;
  readonly frequency: number;
}

export const defaultTuning: Tuning = { note: 'ni', frequency: 220 };
// Saved by earlier versions for scores and preferences that were never tuned.
const formerDefaultFrequencyVou = 440;
const legacyDefaultFrequencyDi = 196;

// Two diatonic tetrachords joined by the separating tone from Ga to Di.
function moriaFromNi(note: TuningNote, [a, b, c]: number[]) {
  return [a, b, c, 12, a, b]
    .slice(0, TUNING_NOTES.indexOf(note))
    .reduce((sum, interval) => sum + interval, 0);
}

export function getNoteFrequency(
  { note: base, frequency }: Tuning,
  note: TuningNote,
  diatonicIntervals: number[],
) {
  const moria =
    moriaFromNi(note, diatonicIntervals) - moriaFromNi(base, diatonicIntervals);
  return frequency * 2 ** (moria / 72);
}

function isFrequency(value: unknown): value is number {
  return typeof value === 'number' && value > 0 && Number.isFinite(value);
}

export interface SavedTuning {
  tuning?: Tuning;
  frequencyNi?: number;
  frequencyVou?: number;
  frequencyDi?: number;
}

// Reads tunings saved by this version or an earlier one. Former defaults
// return undefined, so they follow the current default.
export function readTuning({
  tuning,
  frequencyNi,
  frequencyVou,
  frequencyDi,
}: SavedTuning): Tuning | undefined {
  if (
    tuning != null &&
    TUNING_NOTES.includes(tuning.note) &&
    isFrequency(tuning.frequency)
  ) {
    return { note: tuning.note, frequency: tuning.frequency };
  }
  if (isFrequency(frequencyNi)) {
    return { note: 'ni', frequency: frequencyNi };
  }
  if (isFrequency(frequencyVou)) {
    return frequencyVou === formerDefaultFrequencyVou
      ? undefined
      : { note: 'vou', frequency: frequencyVou };
  }
  if (isFrequency(frequencyDi) && frequencyDi !== legacyDefaultFrequencyDi) {
    return { note: 'di', frequency: frequencyDi };
  }
}
