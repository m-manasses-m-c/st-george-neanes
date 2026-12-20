import { beforeAll, describe, expect, it } from 'vitest';

import type { ScoreElement } from '@/models/Element';
import {
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  TextBoxElement,
} from '@/models/Element';
import { GorgonNeume, QuantitativeNeume, TimeNeume } from '@/models/Neumes';
import { Score } from '@/models/Score';
import { SaveService } from '@/services/SaveService';

import {
  applyInterpretation,
  createInterpretationRule,
  type InterpretationSign,
  parseInterpretationFile,
  serializeInterpretationFile,
} from './Interpretation';
import {
  createPlaybackOptions,
  getBeatTimes,
  PlaybackService,
} from './PlaybackService';

const sign = (
  quantitativeNeume: QuantitativeNeume,
  timeNeume: TimeNeume | null = null,
  gorgonNeume: GorgonNeume | null = null,
): InterpretationSign => ({ quantitativeNeume, timeNeume, gorgonNeume });

function note(
  quantitativeNeume: QuantitativeNeume,
  timeNeume: TimeNeume | null = null,
  gorgonNeume: GorgonNeume | null = null,
) {
  const element = new NoteElement();
  element.quantitativeNeume = quantitativeNeume;
  element.timeNeume = timeNeume;
  element.gorgonNeume = gorgonNeume;
  return element;
}

function indexed(elements: ScoreElement[]) {
  elements.forEach((element, index) => (element.index = index));
  return elements;
}

const service = new PlaybackService();
const options = createPlaybackOptions({ frequencyVou: 440 });
const play = (elements: ScoreElement[], rules = [createRule()]) =>
  service.computePlaybackSequence(elements, options, false, undefined, rules);

// Written: oligon with klasma (2 beats). Sung: oligon and apostrophos
// sharing a gorgon, then oligon (also 2 beats).
function createRule() {
  return createInterpretationRule(
    'Ornamented oligon',
    [sign(QuantitativeNeume.Oligon, TimeNeume.Klasma_Top)],
    [
      sign(QuantitativeNeume.Oligon),
      sign(QuantitativeNeume.Apostrophos, null, GorgonNeume.Gorgon_Top),
      sign(QuantitativeNeume.Oligon),
    ],
  );
}

describe('applyInterpretation', () => {
  it('replaces each written match and points its notes at the written sign', () => {
    const elements = indexed([
      new ModeKeyElement(),
      note(QuantitativeNeume.Ison),
      note(QuantitativeNeume.Oligon, TimeNeume.Klasma_Top),
      note(QuantitativeNeume.Apostrophos),
    ]);
    const result = applyInterpretation(elements, [createRule()]);
    expect(result).toHaveLength(6);
    expect(result.map((e) => e.index)).toEqual([0, 1, 2, 2, 2, 3]);
    expect(
      result.slice(2, 5).map((e) => (e as NoteElement).quantitativeNeume),
    ).toEqual([
      QuantitativeNeume.Oligon,
      QuantitativeNeume.Apostrophos,
      QuantitativeNeume.Oligon,
    ]);
    // The score itself is untouched.
    expect(elements[2]).toBeInstanceOf(NoteElement);
    expect((elements[2] as NoteElement).timeNeume).toBe(TimeNeume.Klasma_Top);
  });

  it('ignores disabled rules and signs that differ in time or gorgon', () => {
    const disabled = { ...createRule(), enabled: false };
    const elements = indexed([
      note(QuantitativeNeume.Oligon, TimeNeume.Klasma_Top),
      note(QuantitativeNeume.Oligon),
    ]);
    expect(applyInterpretation(elements, [disabled])).toEqual(elements);
    expect(applyInterpretation([elements[1]], [createRule()])).toEqual([
      elements[1],
    ]);
  });

  it('treats a gorgon or klasma above or below the neume as the same sign', () => {
    const rule = createInterpretationRule(
      'plain ison',
      [sign(QuantitativeNeume.Ison, null, GorgonNeume.Gorgon_Top)],
      [sign(QuantitativeNeume.Ison)],
    );
    const below = note(QuantitativeNeume.Ison, null, GorgonNeume.Gorgon_Bottom);
    expect(below.gorgonNeume).toBe(GorgonNeume.Gorgon_Bottom);
    const [result] = applyInterpretation(indexed([below]), [
      rule,
    ]) as NoteElement[];
    expect(result.gorgonNeume).toBeNull();
  });

  it('lets the first matching rule win', () => {
    const first = createInterpretationRule(
      'first',
      [sign(QuantitativeNeume.Oligon)],
      [sign(QuantitativeNeume.Petasti)],
    );
    const second = createInterpretationRule(
      'second',
      [sign(QuantitativeNeume.Oligon)],
      [sign(QuantitativeNeume.Apostrophos)],
    );
    const [result] = applyInterpretation(
      indexed([note(QuantitativeNeume.Oligon)]),
      [first, second],
    ) as NoteElement[];
    expect(result.quantitativeNeume).toBe(QuantitativeNeume.Petasti);
  });

  describe('only the complete written pattern triggers a rule', () => {
    // Written: oligon, apostrophos with gorgon, oligon.
    const rule = createInterpretationRule(
      'three signs',
      [
        sign(QuantitativeNeume.Oligon),
        sign(QuantitativeNeume.Apostrophos, null, GorgonNeume.Gorgon_Top),
        sign(QuantitativeNeume.Oligon),
      ],
      [sign(QuantitativeNeume.Petasti)],
    );
    const neumes = (elements: ScoreElement[]) =>
      applyInterpretation(indexed(elements), [rule]).map((e) =>
        e instanceof NoteElement ? e.quantitativeNeume : e.elementType,
      );

    it('leaves the notes alone when the last sign is missing', () => {
      expect(
        neumes([
          note(QuantitativeNeume.Oligon),
          note(QuantitativeNeume.Apostrophos, null, GorgonNeume.Gorgon_Top),
        ]),
      ).toEqual([QuantitativeNeume.Oligon, QuantitativeNeume.Apostrophos]);
    });

    it('leaves the notes alone when one sign is different', () => {
      expect(
        neumes([
          note(QuantitativeNeume.Oligon),
          note(QuantitativeNeume.Apostrophos, null, GorgonNeume.Gorgon_Top),
          note(QuantitativeNeume.Ison),
        ]),
      ).toEqual([
        QuantitativeNeume.Oligon,
        QuantitativeNeume.Apostrophos,
        QuantitativeNeume.Ison,
      ]);
    });

    it('leaves the notes alone when a sign lacks its gorgon or has an extra klasma', () => {
      expect(
        neumes([
          note(QuantitativeNeume.Oligon),
          note(QuantitativeNeume.Apostrophos),
          note(QuantitativeNeume.Oligon),
        ]),
      ).toEqual([
        QuantitativeNeume.Oligon,
        QuantitativeNeume.Apostrophos,
        QuantitativeNeume.Oligon,
      ]);
      expect(
        neumes([
          note(QuantitativeNeume.Oligon),
          note(QuantitativeNeume.Apostrophos, null, GorgonNeume.Gorgon_Top),
          note(QuantitativeNeume.Oligon, TimeNeume.Klasma_Top),
        ]),
      ).toEqual([
        QuantitativeNeume.Oligon,
        QuantitativeNeume.Apostrophos,
        QuantitativeNeume.Oligon,
      ]);
    });

    it('changes only the matching notes inside a longer passage', () => {
      expect(
        neumes([
          note(QuantitativeNeume.Ison),
          note(QuantitativeNeume.Oligon),
          note(QuantitativeNeume.Apostrophos, null, GorgonNeume.Gorgon_Top),
          note(QuantitativeNeume.Oligon),
          note(QuantitativeNeume.Oligon),
        ]),
      ).toEqual([
        QuantitativeNeume.Ison,
        QuantitativeNeume.Petasti,
        QuantitativeNeume.Oligon,
      ]);
    });

    it('does not match across a martyria in the middle', () => {
      const result = neumes([
        note(QuantitativeNeume.Oligon),
        note(QuantitativeNeume.Apostrophos, null, GorgonNeume.Gorgon_Top),
        new MartyriaElement(),
        note(QuantitativeNeume.Oligon),
      ]);
      expect(result[0]).toBe(QuantitativeNeume.Oligon);
      expect(result).toHaveLength(4);
    });
  });

  it('matches a written combination of several signs only as a whole', () => {
    const kentimataWithGorgon: InterpretationSign = {
      ...sign(QuantitativeNeume.OligonPlusKentemata),
      secondaryGorgonNeume: GorgonNeume.Gorgon_Top,
    };
    const rule = createInterpretationRule(
      'Two signs',
      [sign(QuantitativeNeume.Ison), kentimataWithGorgon],
      [
        sign(QuantitativeNeume.Ison),
        sign(QuantitativeNeume.Oligon),
        sign(QuantitativeNeume.Apostrophos, TimeNeume.Klasma_Top),
      ],
    );
    const withGorgon = note(QuantitativeNeume.OligonPlusKentemata);
    withGorgon.secondaryGorgonNeume = GorgonNeume.Gorgon_Top;
    const withoutGorgon = note(QuantitativeNeume.OligonPlusKentemata);

    const matched = applyInterpretation(
      indexed([note(QuantitativeNeume.Ison), withGorgon]),
      [rule],
    ) as NoteElement[];
    expect(matched.map((n) => n.quantitativeNeume)).toEqual([
      QuantitativeNeume.Ison,
      QuantitativeNeume.Oligon,
      QuantitativeNeume.Apostrophos,
    ]);
    expect(matched[2].timeNeume).toBe(TimeNeume.Klasma_Top);
    expect(matched.map((n) => n.index)).toEqual([0, 1, 1]);

    const unmatched = applyInterpretation(
      indexed([note(QuantitativeNeume.Ison), withoutGorgon]),
      [rule],
    ) as NoteElement[];
    expect(unmatched.map((n) => n.quantitativeNeume)).toEqual([
      QuantitativeNeume.Ison,
      QuantitativeNeume.OligonPlusKentemata,
    ]);
  });
});

describe('interpretation playback', () => {
  const score = () =>
    indexed([
      new ModeKeyElement(),
      note(QuantitativeNeume.Ison),
      note(QuantitativeNeume.Oligon, TimeNeume.Klasma_Top),
      note(QuantitativeNeume.Oligon),
      note(QuantitativeNeume.Apostrophos),
    ]);

  it('sings the replacement and continues from where the written signs end', () => {
    const plain = play(score(), []);
    const ornamented = play(score());
    expect(ornamented).toHaveLength(plain.length + 2);
    // Up, down, up again inside the replacement.
    const [, a, b, c] = ornamented.map((e) => e.frequency!);
    expect(a).toBeGreaterThan(ornamented[0].frequency!);
    expect(b).toBeLessThan(a);
    expect(c).toBeCloseTo(a, 6);
    // The signs after it sound exactly as without the rule.
    expect(ornamented.slice(-2).map((e) => e.frequency)).toEqual(
      plain.slice(-2).map((e) => e.frequency),
    );
    expect(ornamented.slice(-2).map((e) => e.transportTime)).toEqual(
      plain.slice(-2).map((e) => e.transportTime),
    );
    expect(ornamented.slice(1, 4).map((e) => e.elementIndex)).toEqual([
      2, 2, 2,
    ]);
  });

  it('keeps the melody on track when the replacement moves a different distance', () => {
    const rule = createInterpretationRule(
      'leap',
      [sign(QuantitativeNeume.Oligon)],
      [sign(QuantitativeNeume.Ison)],
    );
    const elements = () =>
      indexed([
        new ModeKeyElement(),
        note(QuantitativeNeume.Ison),
        note(QuantitativeNeume.Oligon),
        note(QuantitativeNeume.Apostrophos),
      ]);
    const plain = play(elements(), []);
    const changed = play(elements(), [rule]);
    expect(changed[1].frequency).toBeCloseTo(changed[0].frequency!, 6);
    expect(changed[2].frequency).toBeCloseTo(plain[2].frequency!, 6);
  });
});

describe('rhythm-only units', () => {
  it('plays clicks with the written durations and a steady beat', () => {
    const key = new ModeKeyElement();
    key.rhythmOnly = true;
    const events = play(
      indexed([
        key,
        note(QuantitativeNeume.VareiaDotted),
        note(QuantitativeNeume.Ison, null, GorgonNeume.Gorgon_Top),
        note(QuantitativeNeume.Ison),
      ]),
      [],
    );
    expect(events.map((e) => e.type)).toEqual(['rest', 'click', 'click']);
    expect(events.every((e) => e.frequency == null)).toBe(true);
    expect(events.map((e) => (e.duration * e.bpm) / 60)).toEqual([0.5, 0.5, 1]);
    expect(getBeatTimes(events)).toEqual([0, 0.5]);
  });

  it('gives pitched units no metronome', () => {
    const events = play(
      indexed([new ModeKeyElement(), note(QuantitativeNeume.Ison)]),
      [],
    );
    expect(events[0].type).toBe('note');
    expect(getBeatTimes(events)).toEqual([]);
  });

  it('resumes pitch at the next pitched unit', () => {
    const rhythm = new ModeKeyElement();
    rhythm.rhythmOnly = true;
    const title = (text: string) => {
      const box = new TextBoxElement();
      box.content = text;
      box.runningMarkerRole = 'section';
      return box;
    };
    const events = play(
      indexed([
        title('#1'),
        rhythm,
        note(QuantitativeNeume.Ison),
        title('#2'),
        new ModeKeyElement(),
        note(QuantitativeNeume.Ison),
      ]),
      [],
    );
    expect(events.map((e) => e.type)).toEqual(['click', 'note']);
  });
});

describe('saving', () => {
  beforeAll(() => {
    (globalThis as { APP_VERSION?: string }).APP_VERSION = 'test';
  });

  it('round-trips rules and the rhythm-only flag', () => {
    const score = new Score();
    score.interpretationRules = [createRule()];
    const key = new ModeKeyElement();
    key.rhythmOnly = true;
    score.staff.elements.unshift(key);

    const loaded = SaveService.LoadScoreFromJson(
      JSON.parse(JSON.stringify(SaveService.SaveScoreToJson(score))),
    );
    expect(loaded.interpretationRules).toHaveLength(1);
    const [rule] = loaded.interpretationRules;
    expect(rule.name).toBe('Ornamented oligon');
    expect(rule.written).toEqual(score.interpretationRules[0].written);
    expect(rule.soundsLike).toEqual(score.interpretationRules[0].soundsLike);
    expect((loaded.staff.elements[0] as ModeKeyElement).rhythmOnly).toBe(true);
  });

  it('writes nothing new for scores without rules or rhythm-only units', () => {
    const json = JSON.stringify(SaveService.SaveScoreToJson(new Score()));
    expect(json).not.toContain('interpretationRules');
    expect(json).not.toContain('rhythmOnly');
  });

  it('exports and imports rules as a file', () => {
    const rules = parseInterpretationFile(
      serializeInterpretationFile([createRule()]),
    );
    expect(rules).toHaveLength(1);
    expect(rules[0].soundsLike).toHaveLength(3);
    expect(() => parseInterpretationFile('{"rules": []}')).toThrow();
  });
});
