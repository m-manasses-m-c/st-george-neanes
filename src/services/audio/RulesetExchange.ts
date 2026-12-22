import JSZip from 'jszip';

import { EmptyElement, NoteElement, type ScoreElement } from '@/models/Element';
import { Score } from '@/models/Score';
import { cleanName } from '@/services/library/LibraryTree';
import { SaveService } from '@/services/SaveService';

import {
  interpretationFileFormat,
  type InterpretationRule,
  type InterpretationSign,
  parseInterpretationFile,
  toPreviewNote,
} from './Interpretation';
import { compileRuleset, isRuleSeparator, ruleSeparator } from './Ruleset';

export const DEFAULT_RULESET_FILE_NAME = 'interpretation-rules';

export type RulesetExchangeErrorCode =
  'invalid-json' | 'invalid-format' | 'no-rules';

export class RulesetExchangeError extends Error {
  public readonly code: RulesetExchangeErrorCode;

  constructor(code: RulesetExchangeErrorCode, message: string) {
    super(message);
    this.name = 'RulesetExchangeError';
    this.code = code;
  }
}

export interface ExportedRulesetFile {
  blob: Blob;
  fileName: string;
}

export interface ImportedRuleset {
  data: string;
  name: string;
  ruleCount: number;
  rules: InterpretationRule[];
  invalidLines: number[];
}

export function rulesetExportFileName(
  name: string,
  fallback = DEFAULT_RULESET_FILE_NAME,
): string {
  const stripped = cleanName(
    name.replace(/\.(byzx?|json)$/i, '').replace(/[\\/:*?"<>|]/g, '_'),
  );
  return `${stripped || fallback}.byzx`;
}

function signToNote(sign: InterpretationSign): NoteElement {
  const note = toPreviewNote(sign);
  if (sign.marks) {
    Object.assign(note, sign.marks);
  }
  return note;
}

export function rulesToRulesetScore(
  rules: readonly InterpretationRule[],
  title?: string,
): Score {
  const score = new Score();
  score.isRuleset = true;
  const cleanedTitle = title?.trim();
  if (cleanedTitle) {
    score.documentProperties.title = cleanedTitle;
  }

  const elements: ScoreElement[] = [];
  for (const rule of rules) {
    if (!rule.enabled || !rule.written.length || !rule.soundsLike.length) {
      continue;
    }
    const written = rule.written.map(signToNote);
    const sung = rule.soundsLike.map(signToNote);
    sung[sung.length - 1].lineBreak = true;
    elements.push(...written, ruleSeparator(), ...sung);
  }
  score.staff.elements.unshift(...elements);
  return score;
}

// Serializes a ruleset Score or active InterpretationRule list into a valid
// .byzx score JSON with isRuleset set to true.
export function serializeRulesetFile(
  source: Score | readonly InterpretationRule[],
  title?: string,
): string {
  if (Array.isArray(source)) {
    const ruleset = rulesToRulesetScore(source, title);
    return JSON.stringify(SaveService.SaveScoreToJson(ruleset));
  }

  const score = source as Score;
  if (!score.isRuleset && score.interpretationRules.length > 0) {
    const ruleset = rulesToRulesetScore(
      score.interpretationRules,
      title ?? score.documentProperties.title,
    );
    return JSON.stringify(SaveService.SaveScoreToJson(ruleset));
  }

  const json = SaveService.SaveScoreToJson(score);
  json.isRuleset = true;
  delete json.interpretationFileId;
  delete json.interpretationRules;
  return JSON.stringify(json);
}

function normalizeRulesetJsonForExport(data: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data.replace(/^\uFEFF/, ''));
  } catch {
    throw new RulesetExchangeError(
      'invalid-json',
      'Ruleset data is not valid JSON.',
    );
  }

  if (
    parsed != null &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed) &&
    typeof (parsed as { version?: unknown }).version === 'string' &&
    (parsed as { version: string }).version.startsWith('1.') &&
    (parsed as { isRuleset?: unknown }).isRuleset === true
  ) {
    return data;
  }

  let score: Score;
  try {
    score = SaveService.LoadScoreFromJson(parsed as { version: string });
  } catch {
    throw new RulesetExchangeError(
      'invalid-format',
      'Ruleset data is not a valid Neanes ruleset.',
    );
  }
  return serializeRulesetFile(score);
}

export function exportRulesetBlob(
  data: string | Score | readonly InterpretationRule[],
  name: string,
): ExportedRulesetFile {
  const fileName = rulesetExportFileName(name);
  const content =
    typeof data === 'string'
      ? normalizeRulesetJsonForExport(data)
      : serializeRulesetFile(data);
  const blob = new Blob([content], { type: 'application/json' });
  return { blob, fileName };
}

function resolveImportedName(
  fallbackName: string,
  documentTitle?: string,
): string {
  const fromTitle = cleanName(documentTitle ?? '');
  if (fromTitle) {
    return fromTitle;
  }
  const fromFallback = cleanName(fallbackName.replace(/\.(byzx?|json)$/i, ''));
  return fromFallback || DEFAULT_RULESET_FILE_NAME;
}

// Parses an imported .byzx score or legacy interpretation .json text into a
// validated, normalized isRuleset .byzx payload.
export function parseImportedRuleset(
  text: string,
  fallbackName = '',
): ImportedRuleset {
  const cleanedText = text.replace(/^\uFEFF/, '');
  let raw: unknown;
  try {
    raw = JSON.parse(cleanedText);
  } catch {
    throw new RulesetExchangeError(
      'invalid-json',
      'The file is not valid JSON.',
    );
  }

  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new RulesetExchangeError(
      'invalid-format',
      'The file is not a valid interpretation ruleset.',
    );
  }

  const record = raw as Record<string, unknown>;
  if (record.format === interpretationFileFormat) {
    let parsedRules: InterpretationRule[];
    try {
      parsedRules = parseInterpretationFile(cleanedText);
    } catch {
      throw new RulesetExchangeError(
        'invalid-format',
        'The file is not a valid interpretation file.',
      );
    }
    const rulesetScore = rulesToRulesetScore(parsedRules);
    const compiled = compileRuleset(rulesetScore.staff.elements);
    return {
      data: serializeRulesetFile(rulesetScore),
      name: resolveImportedName(fallbackName),
      ruleCount: compiled.rules.length,
      rules: parsedRules,
      invalidLines: compiled.invalidLines,
    };
  }

  let score: Score;
  try {
    score = SaveService.LoadScoreFromJson(raw as { version: string });
  } catch {
    throw new RulesetExchangeError(
      'invalid-format',
      'The file is not a valid Neanes ruleset.',
    );
  }

  if (score.isRuleset) {
    const compiled = compileRuleset(score.staff.elements);
    return {
      data: serializeRulesetFile(score),
      name: resolveImportedName(fallbackName, score.documentProperties.title),
      ruleCount: compiled.rules.length,
      rules: compiled.rules,
      invalidLines: compiled.invalidLines,
    };
  }

  if (score.interpretationRules.length > 0) {
    const converted = rulesToRulesetScore(score.interpretationRules);
    const compiled = compileRuleset(converted.staff.elements);
    return {
      data: serializeRulesetFile(converted),
      name: resolveImportedName(fallbackName, score.documentProperties.title),
      ruleCount: compiled.rules.length,
      rules: score.interpretationRules,
      invalidLines: compiled.invalidLines,
    };
  }

  const compiled = compileRuleset(score.staff.elements);
  const hasRuleElementsOnly = score.staff.elements.every(
    (element) =>
      element instanceof EmptyElement ||
      element instanceof NoteElement ||
      isRuleSeparator(element),
  );
  if (compiled.rules.length > 0 && hasRuleElementsOnly) {
    return {
      data: serializeRulesetFile(score),
      name: resolveImportedName(fallbackName, score.documentProperties.title),
      ruleCount: compiled.rules.length,
      rules: compiled.rules,
      invalidLines: compiled.invalidLines,
    };
  }

  throw new RulesetExchangeError(
    'no-rules',
    'This file does not contain interpretation rules.',
  );
}

// Reads a .byzx, .byz (zipped .byzx), or legacy .json file and parses it as a
// ruleset. Uses ArrayBuffer for JSZip so it works in both browsers and Node.
export async function parseImportedRulesetFile(
  file: Blob & { name: string },
): Promise<ImportedRuleset> {
  let text: string;
  try {
    if (file.name.toLowerCase().endsWith('.byz')) {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const scoreFile = zip.file(/\.byzx$/i)[0];
      if (scoreFile == null) {
        throw new RulesetExchangeError(
          'invalid-format',
          'Could not find a .byzx score inside the .byz file.',
        );
      }
      text = await scoreFile.async('text');
    } else {
      text = await file.text();
    }
  } catch (error) {
    if (error instanceof RulesetExchangeError) {
      throw error;
    }
    throw new RulesetExchangeError(
      'invalid-format',
      error instanceof Error ? error.message : 'Could not read ruleset file.',
    );
  }
  return parseImportedRuleset(text, file.name);
}
