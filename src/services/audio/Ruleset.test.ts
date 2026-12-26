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
import { inlineText, sheetKeyAction } from '@/services/SheetKeyboard';

import {
  BASE_RULESET_ID,
  createNewLibraryScore,
  loadBaseRuleset,
} from './BaseRuleset';
import { applyInterpretation } from './Interpretation';
import { createPlaybackOptions, PlaybackService } from './PlaybackService';
import {
  activeRuleElements,
  compileRuleset,
  ruleActionAt,
  ruleSeparator,
} from './Ruleset';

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
  const patterns = (rules: ReturnType<typeof compileRuleset>['rules']) =>
    rules.map(({ written, soundsLike }) => ({ written, soundsLike }));

  it('loads the built-in interpretation offline for new scores and preserves Off', () => {
    const score = reactive(saved(createNewLibraryScore())) as Score;
    expect(score.interpretationFileId).toBe(BASE_RULESET_ID);
    const personal = documentWith(note(), ruleSeparator(), note(Q.Oligon));
    const state = useRuleset(
      () => score,
      (id) => (id === 'personal' ? personal : undefined),
    );
    expect(state.loading()).toBeUndefined();
    expect(state.missing.value).toBe(false);
    expect(state.compiled.value?.invalidLines).toEqual([]);
    const base = state.playbackRules();
    expect(base).toHaveLength(14);
    score.interpretationFileId = null;
    expect(state.playbackRules()).toEqual([]);
    expect(saved(score).interpretationFileId).toBeNull();
    score.interpretationFileId = 'personal';
    expect(patterns(state.playbackRules())).toEqual(
      patterns(compileRuleset(personal.staff.elements).rules),
    );
    score.interpretationFileId = BASE_RULESET_ID;
    expect(patterns(state.playbackRules())).toEqual(patterns(base));
    expect(saved(new Score()).interpretationFileId).toBeUndefined();
    expect(loadBaseRuleset().interpretationFileId).toBeUndefined();
  });

  it('keeps the bundled file intact when editing a copy', () => {
    const copy = loadBaseRuleset();
    expect(copy.isRuleset).toBe(true);
    expect(copy.documentProperties.title).toBe("St. George's Parish Base");
    const original = patterns(compileRuleset(copy.staff.elements).rules);
    expect(patterns(compileRuleset(saved(copy).staff.elements).rules)).toEqual(
      original,
    );
    copy.staff.elements.splice(0);
    expect(
      patterns(compileRuleset(loadBaseRuleset().staff.elements).rules),
    ).toEqual(original);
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
  it('types text with the keyboard layout and preserves inline labels on reload', () => {
    for (const key of ['j', 'K', '1', ' ', '=', '\u0393', '<', '&', '+']) {
      expect(sheetKeyAction(key, null)).toBe('text');
    }
    expect(sheetKeyAction('ArrowLeft', null)).toBeNull();
    expect(sheetKeyAction('Delete', null)).toBeNull();
    expect(inlineText('<&>').content).toBe('&lt;&amp;&gt;');
    const file = saved(
      documentWith(
        inlineText('Example 1'),
        note(),
        ruleSeparator(),
        note(Q.Oligon),
        inlineText('remark'),
      ),
    );
    const elements = file.staff.elements;
    expect((elements[0] as TextBoxElement).content).toBe('Example 1');
    const result = compileRuleset(elements);
    expect(result.invalidLines).toEqual([]);
    expect(result.rules).toHaveLength(1);
    expect(result.rules[0].written).toHaveLength(1);
    expect(result.rules[0].soundsLike).toHaveLength(1);
  });
  it('uses the same separator for typed equals and the button, including after reload', () => {
    const elements = saved(
      documentWith(note(), ruleSeparator(), end(note(Q.Oligon)), note()),
    ).staff.elements;
    expect(ruleActionAt(elements, 0)).toBeNull();
    const separator = ruleActionAt(elements, 1);
    expect(separator).toBe('remove');
    expect(sheetKeyAction('Backspace', separator)).toBe('remove');
    expect(sheetKeyAction('Delete', separator)).toBe('remove');
    expect(sheetKeyAction('=', separator)).toBe('ignore');
    expect(sheetKeyAction('Enter', ruleActionAt(elements, 2))).toBe('next');
    expect(sheetKeyAction('=', ruleActionAt(elements, 3))).toBe('equals');
    elements.splice(1, 1);
    expect(sheetKeyAction('=', ruleActionAt(elements, 0))).toBe('equals');
    expect((elements[1] as NoteElement).quantitativeNeume).toBe(Q.Oligon);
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
        createPlaybackOptions(),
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
