import JSZip from 'jszip';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  ModeKeyElement,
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

import {
  createInterpretationRule,
  type InterpretationSign,
  serializeInterpretationFile,
} from './Interpretation';
import { compileRuleset, ruleSeparator } from './Ruleset';
import {
  DEFAULT_RULESET_FILE_NAME,
  exportRulesetBlob,
  parseImportedRuleset,
  parseImportedRulesetFile,
  RulesetExchangeError,
  rulesetExportFileName,
  rulesToRulesetScore,
  serializeRulesetFile,
} from './RulesetExchange';

function note(
  quantitativeNeume = Q.Ison,
  timeNeume: TimeNeume | null = null,
  gorgonNeume: GorgonNeume | null = null,
) {
  const element = new NoteElement();
  element.quantitativeNeume = quantitativeNeume;
  element.timeNeume = timeNeume;
  element.gorgonNeume = gorgonNeume;
  return element;
}

function end(element: ScoreElement) {
  element.lineBreak = true;
  return element;
}

function sign(
  quantitativeNeume: QuantitativeNeume,
  timeNeume: TimeNeume | null = null,
  gorgonNeume: GorgonNeume | null = null,
): InterpretationSign {
  return { quantitativeNeume, timeNeume, gorgonNeume };
}

type QuantitativeNeume = Q;

function rulesetScoreWith(...elements: ScoreElement[]) {
  const score = new Score();
  score.isRuleset = true;
  score.staff.elements.unshift(...elements);
  return score;
}

describe('RulesetExchange', () => {
  beforeAll(() => {
    (globalThis as { APP_VERSION?: string }).APP_VERSION = 'test';
  });

  it('builds safe .byzx export filenames', () => {
    expect(rulesetExportFileName('Patriarchal Style')).toBe(
      'Patriarchal Style.byzx',
    );
    expect(rulesetExportFileName('Patriarchal.byzx')).toBe('Patriarchal.byzx');
    expect(rulesetExportFileName('Patriarchal.BYZ')).toBe('Patriarchal.byzx');
    expect(rulesetExportFileName('legacy.json')).toBe('legacy.byzx');
    expect(rulesetExportFileName('A/B:C*D?')).toBe('A_B_C_D_.byzx');
    expect(rulesetExportFileName('   ')).toBe(
      `${DEFAULT_RULESET_FILE_NAME}.byzx`,
    );
  });

  it('round-trips a ruleset Score through serializeRulesetFile and parseImportedRuleset', () => {
    const marked = note(Q.Oligon, TimeNeume.Klasma_Top);
    marked.vocalExpressionNeume = VocalExpressionNeume.Psifiston;
    const replacement = note(Q.Apostrophos, null, GorgonNeume.Gorgon_Top);
    replacement.koronis = true;

    const source = rulesetScoreWith(
      marked,
      ruleSeparator(),
      end(replacement),
      note(Q.Ison),
      note(Q.Oligon),
      ruleSeparator(),
      note(Q.Petasti),
    );
    source.documentProperties.title = 'Mount Athos';

    const serialized = serializeRulesetFile(source);
    const imported = parseImportedRuleset(serialized, 'fallback.byzx');

    expect(imported.name).toBe('Mount Athos');
    expect(imported.ruleCount).toBe(2);
    expect(imported.invalidLines).toEqual([]);
    expect(imported.rules).toHaveLength(2);
    expect(imported.rules[0].written[0].marks?.vocalExpressionNeume).toBe(
      VocalExpressionNeume.Psifiston,
    );
    expect(imported.rules[0].soundsLike[0].marks?.koronis).toBe(true);

    const reloaded = SaveService.LoadScoreFromJson(JSON.parse(imported.data));
    expect(reloaded.isRuleset).toBe(true);
    expect(compileRuleset(reloaded.staff.elements).rules).toHaveLength(2);
  });

  it('converts active InterpretationRule lists into a valid isRuleset .byzx score', () => {
    const activeRule = createInterpretationRule(
      'Ornamented oligon',
      [sign(Q.Oligon, TimeNeume.Klasma_Top)],
      [
        sign(Q.Oligon),
        sign(Q.Apostrophos, null, GorgonNeume.Gorgon_Top),
        sign(Q.Oligon),
      ],
    );
    const disabledRule = {
      ...createInterpretationRule('Disabled', [sign(Q.Ison)], [sign(Q.Oligon)]),
      enabled: false,
    };
    const incompleteRule = createInterpretationRule(
      'Incomplete',
      [sign(Q.Ison)],
      [],
    );

    const ruleset = rulesToRulesetScore([
      activeRule,
      disabledRule,
      incompleteRule,
    ]);
    expect(ruleset.isRuleset).toBe(true);
    expect(compileRuleset(ruleset.staff.elements).rules).toHaveLength(1);

    const json = serializeRulesetFile([
      activeRule,
      disabledRule,
      incompleteRule,
    ]);
    const imported = parseImportedRuleset(json, 'My Embedded Rules.byzx');
    expect(imported.name).toBe('My Embedded Rules');
    expect(imported.ruleCount).toBe(1);
    expect(imported.rules[0].written[0].timeNeume).toBe(TimeNeume.Klasma_Top);
    expect(imported.rules[0].soundsLike).toHaveLength(3);
    expect(disabledRule.enabled).toBe(false);
  });

  it('exports a downloadable Blob and filename from a Score, JSON string, or rule list', async () => {
    const rule = createInterpretationRule(
      'Rule 1',
      [sign(Q.Ison)],
      [sign(Q.Oligon)],
    );
    const fromRules = exportRulesetBlob([rule], 'Athonite');
    expect(fromRules.fileName).toBe('Athonite.byzx');
    expect(fromRules.blob.type).toBe('application/json');

    const text = await fromRules.blob.text();
    const parsed = parseImportedRuleset(text, fromRules.fileName);
    expect(parsed.name).toBe('Athonite');
    expect(parsed.ruleCount).toBe(1);

    const fromJson = exportRulesetBlob(text, 'Copied Rules.byzx');
    expect(fromJson.fileName).toBe('Copied Rules.byzx');
    expect(await fromJson.blob.text()).toBe(text);

    // Non-ruleset score JSON containing embedded rules is normalized to isRuleset: true.
    const regularScore = new Score();
    regularScore.interpretationRules = [rule];
    const regularJson = JSON.stringify(
      SaveService.SaveScoreToJson(regularScore),
    );
    const upgraded = exportRulesetBlob(regularJson, 'Upgraded');
    const upgradedScore = SaveService.LoadScoreFromJson(
      JSON.parse(await upgraded.blob.text()),
    );
    expect(upgradedScore.isRuleset).toBe(true);
    expect(compileRuleset(upgradedScore.staff.elements).rules).toHaveLength(1);
  });

  it('gracefully converts a score with embedded interpretationRules on import', () => {
    const score = new Score();
    score.isRuleset = false;
    score.interpretationRules = [
      createInterpretationRule('Rule A', [sign(Q.Ison)], [sign(Q.Petasti)]),
      createInterpretationRule(
        'Rule B',
        [sign(Q.Oligon)],
        [sign(Q.Apostrophos)],
      ),
    ];
    const raw = JSON.stringify(SaveService.SaveScoreToJson(score));

    const imported = parseImportedRuleset(raw, 'Vespers.byzx');
    expect(imported.name).toBe('Vespers');
    expect(imported.ruleCount).toBe(2);
    expect(imported.rules.map((r) => r.name)).toEqual(['Rule A', 'Rule B']);

    const reloaded = SaveService.LoadScoreFromJson(JSON.parse(imported.data));
    expect(reloaded.isRuleset).toBe(true);
    expect(reloaded.interpretationRules).toEqual([]);
    expect(compileRuleset(reloaded.staff.elements).rules).toHaveLength(2);
  });

  it('gracefully converts a score containing rule lines when isRuleset is false', () => {
    const score = new Score();
    score.isRuleset = false;
    score.staff.elements.unshift(
      note(Q.Ison),
      ruleSeparator(),
      end(note(Q.Oligon)),
    );
    const raw = JSON.stringify(SaveService.SaveScoreToJson(score));

    const imported = parseImportedRuleset(raw, 'Rule Lines.byzx');
    expect(imported.name).toBe('Rule Lines');
    expect(imported.ruleCount).toBe(1);
    const reloaded = SaveService.LoadScoreFromJson(JSON.parse(imported.data));
    expect(reloaded.isRuleset).toBe(true);
  });

  it('imports legacy st-george-neanes-interpretation JSON files', () => {
    const rule = createInterpretationRule(
      'Legacy ornament',
      [sign(Q.Oligon)],
      [sign(Q.Petasti)],
    );
    const legacyText = serializeInterpretationFile([rule]);
    const imported = parseImportedRuleset(legacyText, 'legacy-rules.json');

    expect(imported.name).toBe('legacy-rules');
    expect(imported.ruleCount).toBe(1);
    expect(imported.rules[0].name).toBe('Legacy ornament');
    const reloaded = SaveService.LoadScoreFromJson(JSON.parse(imported.data));
    expect(reloaded.isRuleset).toBe(true);
    expect(compileRuleset(reloaded.staff.elements).rules).toHaveLength(1);
  });

  it('accepts an empty isRuleset score and handles a UTF-8 BOM', () => {
    const emptyRuleset = new Score();
    emptyRuleset.isRuleset = true;
    const jsonWithBom = `\uFEFF${serializeRulesetFile(emptyRuleset)}`;

    const imported = parseImportedRuleset(jsonWithBom, 'Blank Rules.byzx');
    expect(imported.name).toBe('Blank Rules');
    expect(imported.ruleCount).toBe(0);
    expect(imported.invalidLines).toEqual([]);
  });

  it('reads zipped .byz ruleset files through parseImportedRulesetFile', async () => {
    const source = rulesetScoreWith(
      note(Q.Ison),
      ruleSeparator(),
      note(Q.Oligon),
    );
    const zip = new JSZip();
    zip.file('Patriarchal.byzx', serializeRulesetFile(source));
    const bytes = await zip.generateAsync({ type: 'arraybuffer' });
    const file = Object.assign(new Blob([bytes]), { name: 'Patriarchal.byz' });

    const imported = await parseImportedRulesetFile(file);
    expect(imported.name).toBe('Patriarchal');
    expect(imported.ruleCount).toBe(1);
    expect(
      SaveService.LoadScoreFromJson(JSON.parse(imported.data)).isRuleset,
    ).toBe(true);
  });

  it('rejects corrupt JSON, unrelated JSON, and regular scores without rules', async () => {
    const expectCode = (fn: () => unknown, code: string) => {
      try {
        fn();
        expect.unreachable('Expected RulesetExchangeError');
      } catch (error) {
        expect(error).toBeInstanceOf(RulesetExchangeError);
        expect((error as RulesetExchangeError).code).toBe(code);
      }
    };

    expectCode(
      () => parseImportedRuleset('{not json', 'bad.byzx'),
      'invalid-json',
    );
    expectCode(
      () => parseImportedRuleset('[]', 'array.byzx'),
      'invalid-format',
    );
    expectCode(
      () => parseImportedRuleset('{}', 'empty.byzx'),
      'invalid-format',
    );
    expectCode(
      () => parseImportedRuleset('{"version":"99.0"}', 'future.byzx'),
      'invalid-format',
    );
    expectCode(
      () =>
        parseImportedRuleset(
          '{"format":"st-george-neanes-interpretation","rules":"bad"}',
          'bad-legacy.json',
        ),
      'invalid-format',
    );

    // Regular score with Title + ModeKey + notes (no isRuleset, no embedded rules)
    const normalScore = new Score();
    const title = new TextBoxElement();
    title.content = 'Lord I have cried';
    normalScore.staff.elements.unshift(
      title,
      new ModeKeyElement(),
      note(Q.Ison),
      note(Q.Oligon),
    );
    const normalJson = JSON.stringify(SaveService.SaveScoreToJson(normalScore));
    expectCode(
      () => parseImportedRuleset(normalJson, 'Vespers.byzx'),
      'no-rules',
    );

    // Blank non-ruleset score
    const blankScore = JSON.stringify(SaveService.SaveScoreToJson(new Score()));
    expectCode(
      () => parseImportedRuleset(blankScore, 'Blank.byzx'),
      'no-rules',
    );

    // Corrupt .byz zip
    const badZip = Object.assign(new Blob(['not a zip']), {
      name: 'broken.byz',
    });
    await expect(parseImportedRulesetFile(badZip)).rejects.toMatchObject({
      name: 'RulesetExchangeError',
      code: 'invalid-format',
    });

    // Valid .byz zip without any .byzx entry
    const emptyZip = new JSZip();
    emptyZip.file('readme.txt', 'hello');
    const emptyZipBytes = await emptyZip.generateAsync({ type: 'arraybuffer' });
    const missingScoreZip = Object.assign(new Blob([emptyZipBytes]), {
      name: 'no-score.byz',
    });
    await expect(
      parseImportedRulesetFile(missingScoreZip),
    ).rejects.toMatchObject({
      name: 'RulesetExchangeError',
      code: 'invalid-format',
    });
  });
});
