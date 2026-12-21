import { beforeAll, describe, expect, it } from 'vitest';
import { reactive } from 'vue';

import { useRuleset } from '@/composables/useRuleset';
import {
  NoteElement,
  type ScoreElement,
  TextBoxElement,
} from '@/models/Element';
import {
  GorgonNeume,
  QuantitativeNeume as Q,
  TimeNeume,
  VocalExpressionNeume,
} from '@/models/Neumes';
import { Score } from '@/models/Score';
import { SaveService } from '@/services/SaveService';

import { applyInterpretation } from './Interpretation';
import { createPlaybackOptions, PlaybackService } from './PlaybackService';
import { activeRuleElements, compileRuleset, ruleSeparator } from './Ruleset';

function note(neume = Q.Ison) {
  const element = new NoteElement();
  element.quantitativeNeume = neume;
  return element;
}
function end(element: ScoreElement) {
  element.lineBreak = true;
  return element;
}
function documentWith(...elements: ScoreElement[]) {
  const file = new Score();
  file.isRuleset = true;
  file.staff.elements.unshift(...elements);
  return file;
}
function saved(file: Score) {
  return SaveService.LoadScoreFromJson(
    JSON.parse(JSON.stringify(SaveService.SaveScoreToJson(file))),
  );
}

describe('score-authored interpretation rules', () => {
  beforeAll(() => {
    (globalThis as { APP_VERSION?: string }).APP_VERSION = 'test';
  });
  it('round trips separate files, preserving order, explicit breaks and secondary marks', () => {
    const combined = note(Q.OligonPlusIsonPlusKentemata);
    combined.secondaryGorgonNeume = GorgonNeume.GorgonSecondary;
    const source = documentWith(
      note(),
      ruleSeparator(),
      end(combined),
      note(Q.Oligon),
      note(),
      ruleSeparator(),
      note(Q.Oligon),
    );
    const file = saved(source);
    expect(file.isRuleset).toBe(true);
    const { rules, invalidLines } = compileRuleset(file.staff.elements);
    expect(invalidLines).toEqual([]);
    expect(rules).toHaveLength(2);
    expect(rules[0].soundsLike[0].secondaryGorgonNeume).toBe(
      GorgonNeume.GorgonSecondary,
    );
    expect(rules[1].written).toHaveLength(2);
    const score = new Score();
    score.interpretationFileId = 'shared';
    expect(saved(score).interpretationFileId).toBe('shared');
    expect(saved(score).interpretationRules).toEqual([]);
    expect(saved(score).isRuleset).toBe(false);
  });
  it('ignores soft wraps and isolates incomplete or ambiguous lines', () => {
    const right = note();
    right.line = 2;
    right.pageBreak = true;
    const result = compileRuleset([
      note(),
      ruleSeparator(),
      right,
      end(note()),
      ruleSeparator(),
      end(note()),
      note(),
      end(ruleSeparator()),
      note(),
      ruleSeparator(),
      ruleSeparator(),
      end(note()),
      note(),
      new TextBoxElement(),
      ruleSeparator(),
      end(note()),
      note(),
      ruleSeparator(),
      note(),
    ]);
    expect(result.invalidLines).toEqual([2, 3, 4, 5, 6]);
    expect(result.rules).toHaveLength(2);
  });
  it('applies the first matching rule only and respects expressive marks', () => {
    const marked = note(Q.Oligon);
    marked.vocalExpressionNeume = VocalExpressionNeume.Psifiston;
    const replacement = note();
    replacement.koronis = true;
    const { rules } = compileRuleset([
      marked,
      ruleSeparator(),
      end(replacement),
      marked,
      ruleSeparator(),
      note(Q.Apostrophos),
    ]);
    const plain = note(Q.Oligon);
    const [a, b] = applyInterpretation([plain, marked], rules);
    expect(a).toBe(plain);
    expect(b).toMatchObject({ quantitativeNeume: Q.Ison, koronis: true });
    expect(marked.quantitativeNeume).toBe(Q.Oligon);
  });
  it('uses current edits in two scores without copying rules, and never applies a ruleset to itself', () => {
    const file = reactive(
      documentWith(note(), ruleSeparator(), note(Q.Oligon)),
    ) as Score;
    const a = new Score();
    a.interpretationFileId = 'file';
    const b = saved(a);
    const state = reactive({ score: a });
    const selection = useRuleset(
      () => state.score as Score,
      (id) => (id === 'file' ? file : undefined),
    );
    expect(selection.playbackRules()[0].soundsLike[0].quantitativeNeume).toBe(
      Q.Oligon,
    );
    state.score = b;
    const extra = note(Q.Apostrophos);
    extra.timeNeume = TimeNeume.Klasma_Top;
    file.staff.elements.splice(3, 0, extra);
    expect(selection.playbackRules()[0].soundsLike).toHaveLength(2);
    const service = new PlaybackService();
    const original = note();
    const play = () =>
      service.computePlaybackSequence(
        [original],
        createPlaybackOptions({ frequencyVou: 440 }),
        false,
        undefined,
        selection.playbackRules(),
      );
    expect(play()).toHaveLength(2);
    state.score.interpretationFileId = null;
    expect(play()).toHaveLength(1);
    state.score = file;
    expect(selection.playbackRules()).toEqual([]);
    expect(selection.compiled.value?.rules).toHaveLength(1);
  });
  it('copies only active, complete legacy rules without modifying them', () => {
    const { rules } = compileRuleset([
      note(),
      ruleSeparator(),
      end(note(Q.Oligon)),
      note(),
      ruleSeparator(),
      note(),
    ]);
    rules[0].enabled = false;
    const file = saved(documentWith(...activeRuleElements(rules)));
    expect(compileRuleset(file.staff.elements).rules).toHaveLength(1);
    expect(rules[0].enabled).toBe(false);
  });
  it('honors the off setting even when an old score has embedded rules', () => {
    const score = new Score();
    score.interpretationRules = compileRuleset([
      note(),
      ruleSeparator(),
      note(Q.Oligon),
    ]).rules;
    const old = saved(score);
    expect(
      useRuleset(
        () => old,
        () => undefined,
      ).playbackRules(),
    ).toHaveLength(1);
    score.interpretationFileId = null;
    const off = saved(score);
    expect(
      useRuleset(
        () => off,
        () => undefined,
      ).playbackRules(),
    ).toEqual([]);
    expect(off.interpretationRules).toHaveLength(1);
  });
});
