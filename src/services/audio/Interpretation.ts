import type { ScoreElement } from '@/models/Element';
import { NoteElement } from '@/models/Element';
import type {
  GorgonNeume,
  QuantitativeNeume,
  TimeNeume,
} from '@/models/Neumes';
import { getNeumeValue } from '@/models/NeumeValues';

/** One sign in an interpretation rule. */
export interface InterpretationSign {
  quantitativeNeume: QuantitativeNeume;
  timeNeume: TimeNeume | null;
  gorgonNeume: GorgonNeume | null;
  /** Gorgon on the second part of a combined neume, such as kentimata. */
  secondaryGorgonNeume?: GorgonNeume | null;
  // Score-authored rules can also distinguish expressive signs. Unspecified
  // pitch alterations and drone changes are inherited from the source.
  marks?: Partial<
    Pick<
      NoteElement,
      | 'vocalExpressionNeume'
      | 'vareia'
      | 'koronis'
      | 'stavros'
      | 'accidental'
      | 'secondaryAccidental'
      | 'tertiaryAccidental'
      | 'fthora'
      | 'secondaryFthora'
      | 'tertiaryFthora'
      | 'chromaticFthoraNote'
      | 'secondaryChromaticFthoraNote'
      | 'tertiaryChromaticFthoraNote'
      | 'ison'
    >
  >;
}

/**
 * A performance convention: wherever the written signs appear, playback
 * sings the "sounds like" signs instead. The score itself never changes.
 */
export interface InterpretationRule {
  id: string;
  name: string;
  enabled: boolean;
  written: InterpretationSign[];
  soundsLike: InterpretationSign[];
}

export const interpretationFileFormat = 'st-george-neanes-interpretation';

/**
 * Steps to move after the last sung sign of a replaced passage, so the melody
 * carries on from where the written signs end. Read by the analysis service.
 */
export const pitchShiftAfter = new WeakMap<ScoreElement, number>();

export function createInterpretationRule(
  name: string,
  written: InterpretationSign[] = [],
  soundsLike: InterpretationSign[] = [],
): InterpretationRule {
  return {
    id: crypto.randomUUID(),
    name,
    enabled: true,
    written,
    soundsLike,
  };
}

export function toInterpretationSign(note: NoteElement): InterpretationSign {
  return normalizeSign(note);
}

export function toPreviewNote(sign: InterpretationSign) {
  const note = new NoteElement();
  note.quantitativeNeume = sign.quantitativeNeume;
  note.timeNeume = sign.timeNeume;
  note.gorgonNeume = sign.gorgonNeume;
  note.secondaryGorgonNeume = sign.secondaryGorgonNeume ?? null;
  return note;
}

// A gorgon or klasma drawn above or below the neume is the same sign.
const kind = (neume: string | null) =>
  neume?.replace(/_(Top|Bottom)$/, '') ?? null;

const matches = (note: ScoreElement, sign: InterpretationSign) =>
  note instanceof NoteElement &&
  note.quantitativeNeume === sign.quantitativeNeume &&
  (!sign.marks ||
    Object.entries(sign.marks).every(
      ([key, value]) => note[key as keyof NoteElement] === value,
    )) &&
  kind(note.timeNeume) === kind(sign.timeNeume) &&
  kind(note.gorgonNeume) === kind(sign.gorgonNeume) &&
  kind(note.secondaryGorgonNeume) === kind(sign.secondaryGorgonNeume ?? null);

const steps = (signs: readonly { quantitativeNeume: QuantitativeNeume }[]) =>
  signs.reduce((sum, s) => sum + (getNeumeValue(s.quantitativeNeume) ?? 0), 0);

/**
 * Returns the elements playback should analyze, with every passage that
 * matches an enabled rule replaced by that rule's sounding signs. The first
 * rule in the list wins where several match. Replacement notes keep the
 * index of the written note they stand for, so the cursor follows the score.
 */
export function applyInterpretation(
  elements: readonly ScoreElement[],
  rules: readonly InterpretationRule[],
): ScoreElement[] {
  const active = rules.filter(
    (rule) => rule.enabled && rule.written.length && rule.soundsLike.length,
  );
  if (!active.length) {
    return [...elements];
  }

  const result: ScoreElement[] = [];
  let i = 0;
  while (i < elements.length) {
    const rule = active.find((r) =>
      r.written.every((sign, k) => {
        const element = elements[i + k];
        return element != null && matches(element, sign);
      }),
    );
    if (!rule) {
      result.push(elements[i]);
      i++;
      continue;
    }

    const written = elements.slice(i, i + rule.written.length) as NoteElement[];
    const sung = rule.soundsLike.map((sign, k) => {
      const source = written[Math.min(k, written.length - 1)];
      const note = source.clone();
      if (k >= written.length) {
        // Extra sung signs add no ison change or alteration of their own.
        note.ison = null;
        note.fthora = null;
        note.accidental = null;
        note.secondaryFthora = null;
        note.tertiaryFthora = null;
        note.secondaryAccidental = null;
        note.tertiaryAccidental = null;
      }
      note.quantitativeNeume = sign.quantitativeNeume;
      note.timeNeume = sign.timeNeume;
      note.gorgonNeume = sign.gorgonNeume;
      note.secondaryGorgonNeume = sign.secondaryGorgonNeume ?? null;
      if (sign.marks) {
        Object.assign(note, sign.marks);
      }
      note.index = source.index;
      return note;
    });

    const shift = steps(written) - steps(sung);
    if (shift !== 0) {
      pitchShiftAfter.set(sung[sung.length - 1], shift);
    }
    result.push(...sung);
    i += written.length;
  }
  return result;
}

/** Reads rules from an exported file, skipping anything malformed. */
export function parseInterpretationFile(text: string): InterpretationRule[] {
  const data = JSON.parse(text);
  if (data?.format !== interpretationFileFormat || !Array.isArray(data.rules)) {
    throw new Error('Not an interpretation file');
  }
  const isSign = (s: unknown): s is InterpretationSign =>
    typeof s === 'object' &&
    s != null &&
    typeof (s as InterpretationSign).quantitativeNeume === 'string';
  return (data.rules as unknown[])
    .filter(
      (r): r is InterpretationRule =>
        typeof r === 'object' &&
        r != null &&
        Array.isArray((r as InterpretationRule).written) &&
        Array.isArray((r as InterpretationRule).soundsLike) &&
        (r as InterpretationRule).written.every(isSign) &&
        (r as InterpretationRule).soundsLike.every(isSign),
    )
    .map((r) => ({
      id: crypto.randomUUID(),
      name: typeof r.name === 'string' ? r.name : '',
      enabled: r.enabled !== false,
      written: r.written.map(normalizeSign),
      soundsLike: r.soundsLike.map(normalizeSign),
    }));
}

export function serializeInterpretationFile(
  rules: readonly InterpretationRule[],
) {
  return JSON.stringify(
    {
      format: interpretationFileFormat,
      version: 1,
      rules: rules.map(({ name, enabled, written, soundsLike }) => ({
        name,
        enabled,
        written,
        soundsLike,
      })),
    },
    null,
    2,
  );
}

export function normalizeSign(sign: InterpretationSign): InterpretationSign {
  const result: InterpretationSign = {
    quantitativeNeume: sign.quantitativeNeume,
    timeNeume: sign.timeNeume ?? null,
    gorgonNeume: sign.gorgonNeume ?? null,
  };
  if (sign.secondaryGorgonNeume) {
    result.secondaryGorgonNeume = sign.secondaryGorgonNeume;
  }
  return result;
}
