import metadata from '@/assets/fonts/neanes.metadata.json';
import glyphnames from '@/assets/fonts/sbmufl/glyphnames.json';
import type { ScoreElement } from '@/models/Element';
import {
  DropCapElement,
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  TempoElement,
  TextBoxElement,
} from '@/models/Element';
import type { ModeKeyTemplate } from '@/models/ModeKeys';
import { modeKeyTemplates } from '@/models/ModeKeys';
import type { Neume } from '@/models/Neumes';
import {
  Accidental,
  Fthora,
  GorgonNeume,
  Ison,
  Letter,
  MeasureBar,
  MeasureNumber,
  ModeSign,
  Note,
  NoteIndicator,
  QuantitativeNeume,
  RootSign,
  TempoSign,
  Tie,
  TimeNeume,
  VocalExpressionNeume,
} from '@/models/Neumes';
import { PageSetup } from '@/models/PageSetup';
import { BUILT_IN_PARAGRAPH_STYLE_IDS as styles } from '@/models/ParagraphStyle';
import { LayoutService } from '@/services/LayoutService';
import type { SbmuflGlyphName } from '@/services/NeumeMappingService';
import { NeumeMappingService } from '@/services/NeumeMappingService';

import type { PdfConversionResult } from './EzPdfConverter';
import {
  chooseModeKey,
  isDropCapFont,
  normalizeDropCapContent,
  normalizeFontName,
  scaleFromRootSign,
} from './EzPdfConverter';
import type { PdfGlyph, PdfPage } from './PdfPageModel';

type NeumeKind =
  | 'quantitative'
  | 'time'
  | 'gorgon'
  | 'vocal'
  | 'fthora'
  | 'accidental'
  | 'ison'
  | 'tie'
  | 'measureBar'
  | 'measureNumber'
  | 'noteIndicator'
  | 'note'
  | 'root'
  | 'tempo'
  | 'mode'
  | 'letter';

interface NeumeInfo {
  kind: NeumeKind;
  neume: Neume;
  glyphName: string;
}

const enumKinds: [NeumeKind, object][] = [
  ['quantitative', QuantitativeNeume],
  ['time', TimeNeume],
  ['gorgon', GorgonNeume],
  ['vocal', VocalExpressionNeume],
  ['fthora', Fthora],
  ['accidental', Accidental],
  ['ison', Ison],
  ['tie', Tie],
  ['measureBar', MeasureBar],
  ['measureNumber', MeasureNumber],
  ['noteIndicator', NoteIndicator],
  ['note', Note],
  ['root', RootSign],
  ['tempo', TempoSign],
  ['mode', ModeSign],
  ['letter', Letter],
];

const kindByValue = new Map<string, NeumeKind>();
for (const [kind, values] of enumKinds) {
  for (const value of Object.values(values)) {
    kindByValue.set(value as string, kind);
  }
}

const codepointToGlyphName = new Map<number, string>();
for (const [name, data] of Object.entries(
  glyphnames as Record<string, { codepoint: string }>,
)) {
  codepointToGlyphName.set(Number('0x' + data.codepoint.substring(2)), name);
}
for (const [name, data] of Object.entries(
  metadata.optionalGlyphs as Record<string, { codepoint: string }>,
)) {
  codepointToGlyphName.set(Number('0x' + data.codepoint.substring(2)), name);
}

// Optional glyphs whose stylistic alternate maps to a distinct ModeSign enum.
const OPTIONAL_GLYPH_OVERRIDES: Record<string, Neume> = {
  'modeFirst.salt01': ModeSign.AlphaWithDeltaHat,
  'modeFourth.salt01': ModeSign.DeltaWithDeltaHat,
};

const MODE_NOTE_SIGNS = new Set<ModeSign>([
  ModeSign.Ni,
  ModeSign.Pa,
  ModeSign.Vou,
  ModeSign.Ga,
  ModeSign.Thi,
  ModeSign.Ke,
  ModeSign.Zo,
]);

const MODE_ABOVE_NEUMES = new Set<ModeSign>([
  ModeSign.Elaphron,
  ModeSign.ElaphronPlusApostrophos,
  ModeSign.OligonPlusKentima,
  ModeSign.OligonPlusHypsili,
]);

// Localized labels rendered by ModeKey.vue when rhythmOnly is enabled.
const RHYTHM_ONLY_LABELS = new Set([
  'rhythm only',
  'μόνο ρυθμός',
  'hanya ritme',
  'doar ritm',
  'только ритм',
]);

const RTL_SCRIPT_RE =
  /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function lookupSbmuflName(glyphName: string): NeumeInfo | null {
  const override = OPTIONAL_GLYPH_OVERRIDES[glyphName];
  if (override != null) {
    const kind = kindByValue.get(override);
    return kind ? { kind, neume: override, glyphName } : null;
  }

  let neume = NeumeMappingService.getReverseMapping(
    glyphName as SbmuflGlyphName,
  );
  if (neume == null && glyphName.includes('.')) {
    const base = glyphName.slice(0, glyphName.indexOf('.'));
    neume = NeumeMappingService.getReverseMapping(base as SbmuflGlyphName);
  }
  if (neume == null) {
    return null;
  }

  const kind = kindByValue.get(neume);
  return kind == null ? null : { kind, neume, glyphName };
}

function isEzFont(fontName: string) {
  const key = normalizeFontName(fontName);
  return key.startsWith('ez') && !key.startsWith('ezomega');
}

function isNeanesFontName(fontName: string) {
  return normalizeFontName(fontName).startsWith('neanes');
}

function decodeSbmuflGlyph(glyph: PdfGlyph): NeumeInfo | null {
  if (
    isEzFont(glyph.font) ||
    isDropCapFont(glyph.font) ||
    glyph.text.length === 0
  ) {
    return null;
  }
  const cp = glyph.text.codePointAt(0)!;
  const glyphName = codepointToGlyphName.get(cp);
  if (glyphName == null) {
    return null;
  }
  return lookupSbmuflName(glyphName);
}

/**
 * Returns true if the PDF contains SBMuFL Byzantine notation glyphs such as
 * those exported by Neanes / St. George Neane's.
 */
export function isNeanesPdf(pages: PdfPage[]): boolean {
  for (const page of pages) {
    for (const glyph of page.glyphs) {
      const info = decodeSbmuflGlyph(glyph);
      if (
        info != null &&
        info.kind !== 'letter' &&
        (info.kind === 'quantitative' ||
          info.kind === 'mode' ||
          info.kind === 'note' ||
          info.kind === 'root' ||
          isNeanesFontName(glyph.font))
      ) {
        return true;
      }
    }
  }
  return false;
}

type Token =
  | { type: 'sbm'; info: NeumeInfo; glyph: PdfGlyph }
  | { type: 'text'; glyph: PdfGlyph };

interface ParsedModeKey {
  isPlagal: boolean;
  isVarys: boolean;
  martyria: ModeSign | null;
  note: ModeSign | null;
  note2: ModeSign | null;
  fthoraAboveNote: Fthora | null;
  fthoraAboveNote2: Fthora | null;
  quantitativeNeumeAboveNote: ModeSign | null;
  quantitativeNeumeAboveNote2: ModeSign | null;
  quantitativeNeumeRight: QuantitativeNeume | null;
  fthoraAboveQuantitativeNeumeRight: Fthora | null;
  tempo: TempoSign | null;
  tempoAlignRight: boolean;
  showAmbitus: boolean;
}

interface MartyriaRecord {
  element: MartyriaElement;
  printedNote: Note;
  printedRootSign: RootSign;
  printedScale: MartyriaElement['scale'];
  hasPrecedingModeOrMartyria: boolean;
}

function median(values: number[], fallback: number) {
  if (values.length === 0) {
    return fallback;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function normalizeModeMartyria(sign: ModeSign | null): ModeSign | null {
  if (sign === ModeSign.AlphaWithHypsili) {
    return ModeSign.AlphaWithDeltaHat;
  }
  if (sign === ModeSign.DeltaWithHypsili) {
    return ModeSign.DeltaWithDeltaHat;
  }
  return sign;
}

function matchModeKeyTemplate(
  parsed: ParsedModeKey,
): { template: ModeKeyTemplate; useOptionalFthoras: boolean } | null {
  const candidates = modeKeyTemplates.filter((t) => {
    const tPlagal = t.mode > 4 && t.mode !== 7;
    const tVarys = t.mode === 7;
    return tPlagal === parsed.isPlagal && tVarys === parsed.isVarys;
  });

  const exactMatch = (relaxHat: boolean) => {
    for (const t of candidates) {
      const martyriaMatch = relaxHat
        ? normalizeModeMartyria(t.martyria) ===
          normalizeModeMartyria(parsed.martyria)
        : t.martyria === parsed.martyria;
      if (!martyriaMatch) {
        continue;
      }
      if (
        (t.note ?? null) !== parsed.note ||
        (t.note2 ?? null) !== parsed.note2 ||
        (t.quantitativeNeumeAboveNote ?? null) !==
          parsed.quantitativeNeumeAboveNote ||
        (t.quantitativeNeumeAboveNote2 ?? null) !==
          parsed.quantitativeNeumeAboveNote2 ||
        (t.quantitativeNeumeRight ?? null) !== parsed.quantitativeNeumeRight ||
        (t.fthoraAboveNote2 ?? null) !== parsed.fthoraAboveNote2 ||
        (t.fthoraAboveQuantitativeNeumeRight ?? null) !==
          parsed.fthoraAboveQuantitativeNeumeRight
      ) {
        continue;
      }
      if ((t.fthoraAboveNote ?? null) === parsed.fthoraAboveNote) {
        return { template: t, useOptionalFthoras: false };
      }
      if (
        t.optionalFthoras?.fthoraAboveNote != null &&
        t.optionalFthoras.fthoraAboveNote === parsed.fthoraAboveNote
      ) {
        return { template: t, useOptionalFthoras: true };
      }
    }
    return null;
  };

  return exactMatch(false) ?? exactMatch(true);
}

function buildModeKeyElement(parsed: ParsedModeKey): ModeKeyElement {
  const matched = matchModeKeyTemplate(parsed);
  let modeKey: ModeKeyElement;

  if (matched != null) {
    modeKey = ModeKeyElement.createFromTemplate(
      matched.template,
      matched.useOptionalFthoras,
    );
  } else {
    // Fallback: pick closest template by martyria and overlay visual signs.
    const closest = modeKeyTemplates.find(
      (t) =>
        t.mode > 4 &&
        (t.mode !== 7) === parsed.isPlagal &&
        (t.mode === 7) === parsed.isVarys &&
        normalizeModeMartyria(t.martyria) ===
          normalizeModeMartyria(parsed.martyria),
    );
    modeKey = closest
      ? ModeKeyElement.createFromTemplate(closest)
      : new ModeKeyElement();
    if (parsed.martyria != null) {
      modeKey.martyria = parsed.martyria;
    }
    modeKey.note = parsed.note;
    modeKey.note2 = parsed.note2;
    modeKey.fthoraAboveNote = parsed.fthoraAboveNote;
    modeKey.fthoraAboveNote2 = parsed.fthoraAboveNote2;
    modeKey.quantitativeNeumeAboveNote = parsed.quantitativeNeumeAboveNote;
    modeKey.quantitativeNeumeAboveNote2 = parsed.quantitativeNeumeAboveNote2;
    modeKey.quantitativeNeumeRight = parsed.quantitativeNeumeRight;
    modeKey.fthoraAboveQuantitativeNeumeRight =
      parsed.fthoraAboveQuantitativeNeumeRight;
  }

  if (parsed.tempo != null) {
    modeKey.tempo = parsed.tempo;
    modeKey.bpm = TempoElement.getDefaultBpm(parsed.tempo);
    modeKey.tempoAlignRight = parsed.tempoAlignRight;
  }
  if (parsed.showAmbitus) {
    modeKey.showAmbitus = true;
  }

  return modeKey;
}

function splitVisualRuns(glyphs: PdfGlyph[]): PdfGlyph[][] {
  if (glyphs.length === 0) {
    return [];
  }
  const runs: PdfGlyph[][] = [[glyphs[0]]];
  for (let i = 1; i < glyphs.length; i++) {
    const prev = glyphs[i - 1];
    const curr = glyphs[i];
    const size = Math.max(prev.size, curr.size, 8);
    if (
      Math.abs(curr.y - prev.y) > size * 0.45 ||
      curr.x < prev.x - size * 0.35
    ) {
      runs.push([curr]);
    } else {
      runs[runs.length - 1].push(curr);
    }
  }
  return runs;
}

function normalizeLigatures(text: string): string {
  return text.replace(/[\uFB00-\uFB06]/g, (ch) => ch.normalize('NFKC'));
}

function joinVisualRun(glyphs: PdfGlyph[]): string {
  if (glyphs.length === 0) {
    return '';
  }
  const hasRtl = glyphs.some((g) => RTL_SCRIPT_RE.test(g.text));
  if (hasRtl) {
    // Skia/PDF emits RTL scripts in visual left-to-right order. Reverse at the
    // glyph level so multi-character ligatures (e.g. Arabic lam-alef) keep
    // their logical character order.
    let text = '';
    for (let i = glyphs.length - 1; i >= 0; i--) {
      const g = glyphs[i];
      if (i < glyphs.length - 1) {
        const nextVisual = glyphs[i + 1];
        const gap = nextVisual.x - (g.x + g.width);
        const size = Math.max(nextVisual.size, g.size, 8);
        if (
          gap > size * 0.18 &&
          !text.endsWith(' ') &&
          !g.text.startsWith(' ') &&
          !g.text.startsWith('\u00a0')
        ) {
          text += ' ';
        }
      }
      text += g.text.replace(/\0/g, '');
    }
    return text;
  }

  let text = '';
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    if (i > 0) {
      const prev = glyphs[i - 1];
      const gap = g.x - (prev.x + prev.width);
      const size = Math.max(prev.size, g.size, 8);
      if (
        gap > size * 0.18 &&
        !text.endsWith(' ') &&
        !g.text.startsWith(' ') &&
        !g.text.startsWith('\u00a0')
      ) {
        text += ' ';
      }
    }
    text += g.text.replace(/\0/g, '');
  }
  return normalizeLigatures(text);
}

function assembleLineText(glyphs: PdfGlyph[]): string {
  const runs = splitVisualRuns(glyphs);
  return runs
    .map(joinVisualRun)
    .join(' ')
    .replace(/\u00a0+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPureTatweel(text: string) {
  return text.length > 0 && /^[\u0640\s]+$/.test(text);
}

function parseNoteLyrics(
  glyphs: PdfGlyph[],
  rtl: boolean,
): { lyrics: string; isMelisma: boolean; isHyphen: boolean } {
  if (glyphs.length === 0) {
    return { lyrics: '', isMelisma: false, isHyphen: false };
  }

  const runs = splitVisualRuns(glyphs);
  let isMelisma = false;
  let isHyphen = false;

  if (rtl) {
    // In Melkite RTL, Neanes renders the syllable run first and the melisma
    // tatweel extension as a separate run to its left.
    const kept: string[] = [];
    for (let i = 0; i < runs.length; i++) {
      const text = joinVisualRun(runs[i]);
      if (i > 0 && isPureTatweel(text)) {
        isMelisma = true;
        continue;
      }
      if (text.trim() !== '') {
        kept.push(text);
      }
    }
    return {
      lyrics: kept.join('').trim(),
      isMelisma,
      isHyphen: false,
    };
  }

  // In LTR, melisma hyphens are emitted as trailing "-" glyphs after the
  // syllable (either separated or immediately adjacent when tight).
  let lyrics = joinVisualRun(glyphs).trim();
  const stripped = lyrics.replace(/(?:\s*-)+$/, '');
  if (stripped !== lyrics) {
    lyrics = stripped.trimEnd();
    isMelisma = true;
    isHyphen = true;
  }

  return { lyrics, isMelisma, isHyphen };
}

function baseRootSign(rootSign: RootSign): RootSign {
  if (rootSign.endsWith('Low')) {
    const candidate = rootSign.slice(0, -3);
    if (kindByValue.get(candidate) === 'root') {
      return candidate as RootSign;
    }
  }
  return rootSign;
}

/**
 * Converts a PDF exported by Neanes / St. George Neane's (containing SBMuFL
 * Byzantine notation glyphs) back into Neanes score elements.
 */
export class NeanesPdfConverter {
  public convert(pages: PdfPage[]): PdfConversionResult {
    const unknownGlyphs = new Set<string>();
    const neumeSizes: number[] = [];
    const fontCounts = new Map<string, number>();

    const pageTokens: { page: PdfPage; tokens: Token[] }[] = pages.map(
      (page) => {
        const tokens: Token[] = [];
        for (const glyph of page.glyphs) {
          const info = decodeSbmuflGlyph(glyph);
          if (info != null && info.kind !== 'letter') {
            tokens.push({ type: 'sbm', info, glyph });
            if (
              info.kind === 'quantitative' ||
              info.kind === 'note' ||
              info.kind === 'mode'
            ) {
              neumeSizes.push(glyph.size);
            }
            const norm = normalizeFontName(glyph.font);
            if (norm) {
              fontCounts.set(norm, (fontCounts.get(norm) ?? 0) + 1);
            }
            continue;
          }

          if (isNeanesFontName(glyph.font)) {
            const cp = glyph.text.codePointAt(0);
            const knownName =
              cp != null ? codepointToGlyphName.get(cp) : undefined;
            if (
              glyph.text.trim() !== '' &&
              knownName !== 'martyriaTick' &&
              info?.kind !== 'letter'
            ) {
              unknownGlyphs.add(
                `${glyph.font} U+${(cp ?? 0).toString(16).toUpperCase()}`,
              );
            }
            continue;
          }

          tokens.push({ type: 'text', glyph });
        }
        return { page, tokens };
      },
    );

    const neumeSize = median(neumeSizes, 20);
    const detectedFont = this.detectFont(fontCounts, pageTokens, neumeSize);
    const rtl = detectedFont.melkiteRtl;

    const elements: ScoreElement[] = [];
    const martyriaRecords: MartyriaRecord[] = [];
    let hasModeOrMartyria = false;
    let inlineModeSigns: string[] = [];

    for (const { page, tokens } of pageTokens) {
      const pageResult = this.convertPageTokens(
        page,
        tokens,
        neumeSize,
        rtl,
        hasModeOrMartyria,
        inlineModeSigns,
      );
      elements.push(...pageResult.elements);
      martyriaRecords.push(...pageResult.martyriaRecords);
      hasModeOrMartyria = pageResult.hasModeOrMartyria;
      inlineModeSigns = pageResult.inlineModeSigns;
    }

    this.propagateHyphenMelismas(elements);
    this.reconcileMartyriae(elements, martyriaRecords);
    this.markPracticeUnitTitles(elements);

    const noteCount = elements.filter((e) => e instanceof NoteElement).length;

    return {
      elements,
      noteCount,
      unknownGlyphs: [...unknownGlyphs],
      pageSetup:
        detectedFont.melkiteRtl || detectedFont.neumeDefaultFontFamily
          ? {
              ...(detectedFont.melkiteRtl ? { melkiteRtl: true } : {}),
              ...(detectedFont.neumeDefaultFontFamily
                ? {
                    neumeDefaultFontFamily: detectedFont.neumeDefaultFontFamily,
                  }
                : {}),
            }
          : undefined,
    };
  }

  private detectFont(
    fontCounts: Map<string, number>,
    pageTokens: { page: PdfPage; tokens: Token[] }[],
    neumeSize: number,
  ): { melkiteRtl: boolean; neumeDefaultFontFamily?: string } {
    for (const fontKey of fontCounts.keys()) {
      if (fontKey.startsWith('neanesrtl')) {
        return { melkiteRtl: true, neumeDefaultFontFamily: 'NeanesRTL' };
      }
      if (fontKey.startsWith('neanesstathisseries')) {
        return {
          melkiteRtl: false,
          neumeDefaultFontFamily: 'NeanesStathisSeries',
        };
      }
    }

    // If the PDF font name was stripped (e.g. OTS-derived-font), infer RTL
    // from note progression direction along horizontal music lines.
    let ltrSteps = 0;
    let rtlSteps = 0;
    for (const { tokens } of pageTokens) {
      let prev: PdfGlyph | null = null;
      for (const token of tokens) {
        if (token.type !== 'sbm' || token.info.kind !== 'quantitative') {
          continue;
        }
        if (
          prev != null &&
          Math.abs(token.glyph.y - prev.y) <= neumeSize * 0.25
        ) {
          if (token.glyph.x > prev.x + 1) {
            ltrSteps++;
          } else if (token.glyph.x < prev.x - 1) {
            rtlSteps++;
          }
        }
        prev = token.glyph;
      }
    }
    if (rtlSteps > ltrSteps && rtlSteps >= 3) {
      return { melkiteRtl: true, neumeDefaultFontFamily: 'NeanesRTL' };
    }
    return { melkiteRtl: false };
  }

  private convertPageTokens(
    page: PdfPage,
    tokens: Token[],
    neumeSize: number,
    rtl: boolean,
    initialHasModeOrMartyria: boolean,
    initialInlineModeSigns: string[],
  ) {
    const elements: ScoreElement[] = [];
    const martyriaRecords: MartyriaRecord[] = [];
    let hasModeOrMartyria = initialHasModeOrMartyria;
    let inlineModeSigns = [...initialInlineModeSigns];

    let pendingVareia = false;
    let pendingTimeNeume: TimeNeume | null = null;
    let pendingMeasureBarLeft: MeasureBar | null = null;
    let pendingTempoLeft: TempoSign | null = null;

    let currentNote: NoteElement | null = null;
    let currentNoteGlyph: PdfGlyph | null = null;
    let currentNoteHadLyrics = false;

    let currentMartyria: MartyriaElement | null = null;
    let currentMartyriaGlyph: PdfGlyph | null = null;

    let currentLineY: number | null = null;
    let currentLineLyricY: number | null = null;

    const resetCurrentElement = () => {
      currentNote = null;
      currentNoteGlyph = null;
      currentNoteHadLyrics = false;
      currentMartyria = null;
      currentMartyriaGlyph = null;
    };

    const flushInlineModeIfNeeded = () => {
      if (inlineModeSigns.length > 0 && !hasModeOrMartyria) {
        const modeKey = chooseModeKey([], inlineModeSigns);
        if (modeKey != null) {
          elements.push(modeKey);
          hasModeOrMartyria = true;
        }
      }
      inlineModeSigns = [];
    };

    const findNextAnchorToken = (from: number): Token | null => {
      for (let j = from; j < tokens.length; j++) {
        const t = tokens[j];
        if (t.type === 'sbm') {
          if (
            t.info.kind === 'quantitative' ||
            t.info.kind === 'note' ||
            t.info.kind === 'mode'
          ) {
            return t;
          }
        }
      }
      return null;
    };

    const isSameMusicLine = (y1: number, y2: number) =>
      Math.abs(y1 - y2) <= neumeSize * 0.7;

    let i = 0;
    while (i < tokens.length) {
      const token = tokens[i];

      // 1. Standalone ModeKey starting with ModeSign.Ekhos
      if (
        token.type === 'sbm' &&
        token.info.kind === 'mode' &&
        token.info.neume === ModeSign.Ekhos
      ) {
        resetCurrentElement();
        pendingVareia = false;
        pendingTimeNeume = null;
        pendingMeasureBarLeft = null;
        pendingTempoLeft = null;
        inlineModeSigns = [];

        const { modeKey, nextIndex } = this.parseModeKey(
          tokens,
          i,
          page.width,
          neumeSize,
        );
        elements.push(modeKey);
        hasModeOrMartyria = true;
        currentLineY = null;
        currentLineLyricY = null;
        i = nextIndex;
        continue;
      }

      // 2. Inline ModeSign (e.g. RichTextBox custom mode key like "pl. 4")
      if (token.type === 'sbm' && token.info.kind === 'mode') {
        inlineModeSigns.push(token.info.glyphName);
        i++;
        continue;
      }

      // 3. Text run (could be lyrics of currentNote, DropCap, rhythm-only label, or TextBox)
      if (token.type === 'text') {
        let end = i;
        while (end < tokens.length && tokens[end].type === 'text') {
          end++;
        }
        const textGlyphs = tokens
          .slice(i, end)
          .map((t) => (t as { type: 'text'; glyph: PdfGlyph }).glyph);

        let remaining = textGlyphs;

        // First peel off any lyric glyphs belonging to currentNote.
        if (currentNote != null && currentNoteGlyph != null) {
          const noteY = currentNoteGlyph.y;
          const noteSize = currentNoteGlyph.size || neumeSize;
          const noteLeft = currentNoteGlyph.x;
          const noteRight = currentNoteGlyph.x + currentNoteGlyph.width;
          const noteCenter = (noteLeft + noteRight) / 2;

          let splitAt = 0;
          while (splitAt < remaining.length) {
            const g = remaining[splitAt];
            if (isDropCapFont(g.font)) {
              break;
            }
            const dy = g.y - noteY;
            const inLyricBand =
              currentLineLyricY != null
                ? Math.abs(g.y - currentLineLyricY) <= noteSize * 0.45
                : dy > noteSize * 0.25 && dy < noteSize * 1.9;
            if (!inLyricBand || g.size >= noteSize * 0.95) {
              break;
            }
            // If this is the first lyric glyph, ensure it is horizontally near
            // the note rather than a prose line starting at the page margin.
            if (splitAt === 0) {
              const gCenter = g.x + g.width / 2;
              if (Math.abs(gCenter - noteCenter) > noteSize * 4.5) {
                break;
              }
            } else {
              // Stop if the text jumped to a completely different horizontal
              // block (e.g. prose below or drop cap) on a different y.
              const prev = remaining[splitAt - 1];
              if (Math.abs(g.y - prev.y) > Math.max(g.size, 8) * 0.5) {
                break;
              }
            }
            splitAt++;
          }

          if (splitAt > 0) {
            const lyricGlyphs = remaining.slice(0, splitAt);
            const parsed = parseNoteLyrics(lyricGlyphs, rtl);
            // Guard against mistaking a multi-word centered TextBox under the
            // last note of a section for a single syllable.
            const wordCount = parsed.lyrics.split(/\s+/).filter(Boolean).length;
            const firstLyricY = lyricGlyphs[0].y;
            const matchesLineLyricY =
              currentLineLyricY != null &&
              Math.abs(firstLyricY - currentLineLyricY) <= noteSize * 0.35;
            const looksLikeProse =
              !matchesLineLyricY &&
              wordCount >= 3 &&
              lyricGlyphs[lyricGlyphs.length - 1].x - lyricGlyphs[0].x >
                noteSize * 4;

            if (!looksLikeProse) {
              if (parsed.lyrics !== '') {
                currentNote.lyrics = currentNote.lyrics
                  ? `${currentNote.lyrics} ${parsed.lyrics}`
                  : parsed.lyrics;
              }
              if (parsed.isMelisma) {
                currentNote.isMelisma = true;
              }
              if (parsed.isHyphen) {
                currentNote.isHyphen = true;
              }
              currentNoteHadLyrics = true;
              if (currentLineLyricY == null) {
                currentLineLyricY = firstLyricY;
              }
              remaining = remaining.slice(splitAt);
            }
          }
        }

        // Handle any remaining non-lyric text (DropCaps, rhythm-only mode keys,
        // titles, headings, prose).
        if (remaining.length > 0) {
          const nextAnchor = findNextAnchorToken(end);
          const nextNoteGlyph =
            nextAnchor?.type === 'sbm' &&
            nextAnchor.info.kind === 'quantitative'
              ? nextAnchor.glyph
              : null;

          // Group remaining text glyphs into visual lines by y, keeping
          // dedicated drop-cap fonts (such as Goudy Initialen) separate from
          // surrounding headings or prose so they never merge into a text box.
          const textLines: PdfGlyph[][] = [];
          for (const g of remaining) {
            const lastLine = textLines[textLines.length - 1];
            const tol = Math.max(g.size, 8) * 0.45;
            const fontKindChanged =
              lastLine != null &&
              isDropCapFont(g.font) !== isDropCapFont(lastLine[0].font);
            if (
              lastLine == null ||
              fontKindChanged ||
              Math.abs(g.y - lastLine[0].y) > tol
            ) {
              textLines.push([g]);
            } else {
              lastLine.push(g);
            }
          }

          for (let lineIdx = 0; lineIdx < textLines.length; lineIdx++) {
            const lineGlyphs = textLines[lineIdx];
            const isDropCapFontLine = isDropCapFont(lineGlyphs[0].font);
            const rawText = assembleLineText(lineGlyphs);
            const text = isDropCapFontLine
              ? normalizeDropCapContent(rawText, lineGlyphs[0].font)
              : rawText;
            if (text === '') {
              continue;
            }

            const maxSize = Math.max(...lineGlyphs.map((g) => g.size));
            const lineY = lineGlyphs[0].y;
            const lineX = lineGlyphs[0].x;

            // Recognize dedicated drop-cap fonts (e.g. Goudy Initialen)
            // regardless of font size threshold, as well as large single/short
            // initials right before the next note.
            const isSizedDropCap =
              lineIdx === textLines.length - 1 &&
              nextNoteGlyph != null &&
              text.length <= 3 &&
              maxSize >= neumeSize * 1.35 &&
              Math.abs(lineY - nextNoteGlyph.y) <= neumeSize * 2.2 &&
              (rtl ? lineX > nextNoteGlyph.x : lineX < nextNoteGlyph.x);

            if ((isDropCapFontLine && text.length <= 3) || isSizedDropCap) {
              flushInlineModeIfNeeded();
              resetCurrentElement();
              // Leave fontFamily null so the imported drop cap inherits the
              // document's Drop Cap paragraph style cleanly across devices.
              const dropCap = new DropCapElement();
              dropCap.content = text;
              elements.push(dropCap);
              continue;
            }

            // Skip isolated page numbers at the extreme top or bottom margin.
            if (
              /^\d+$/.test(text) &&
              (lineY < page.height * 0.08 || lineY > page.height * 0.92)
            ) {
              continue;
            }

            // Recognize exported rhythm-only ModeKey label.
            if (RHYTHM_ONLY_LABELS.has(text.toLowerCase())) {
              resetCurrentElement();
              inlineModeSigns = [];
              const modeKey = new ModeKeyElement();
              modeKey.rhythmOnly = true;
              elements.push(modeKey);
              hasModeOrMartyria = true;
              currentLineY = null;
              currentLineLyricY = null;
              continue;
            }

            resetCurrentElement();
            const textBox = new TextBoxElement();
            textBox.content = text;
            textBox.paragraphStyleId =
              elements.length === 0 && maxSize >= neumeSize * 0.85
                ? styles.Title
                : styles.DefaultText;
            elements.push(textBox);
            currentLineY = null;
            currentLineLyricY = null;
          }
        }

        i = end;
        continue;
      }

      // 4. SBMuFL notation token
      const { info, glyph } = token;

      // Quantitative neume -> either martyria.quantitativeNeume (alignRight) or a new NoteElement
      if (info.kind === 'quantitative') {
        if (
          currentMartyria != null &&
          currentMartyriaGlyph != null &&
          currentMartyria.alignRight &&
          currentMartyria.quantitativeNeume == null &&
          isSameMusicLine(glyph.y, currentMartyriaGlyph.y) &&
          Math.abs(
            glyph.x - (currentMartyriaGlyph.x + currentMartyriaGlyph.width),
          ) <=
            neumeSize * 2.5
        ) {
          currentMartyria.quantitativeNeume = info.neume as QuantitativeNeume;
          i++;
          continue;
        }

        flushInlineModeIfNeeded();
        if (currentLineY == null || !isSameMusicLine(glyph.y, currentLineY)) {
          currentLineY = glyph.y;
          currentLineLyricY = null;
        }

        const note = new NoteElement();
        note.quantitativeNeume = info.neume as QuantitativeNeume;
        if (pendingVareia) {
          note.vareia = true;
          pendingVareia = false;
        }
        if (pendingTimeNeume != null) {
          note.timeNeume = pendingTimeNeume;
          pendingTimeNeume = null;
        }
        if (pendingMeasureBarLeft != null) {
          note.measureBarLeft = pendingMeasureBarLeft;
          pendingMeasureBarLeft = null;
        }
        if (pendingTempoLeft != null) {
          const tempo = new TempoElement();
          tempo.neume = pendingTempoLeft;
          tempo.bpm = TempoElement.getDefaultBpm(pendingTempoLeft);
          elements.push(tempo);
          pendingTempoLeft = null;
        }

        elements.push(note);
        currentNote = note;
        currentNoteGlyph = glyph;
        currentNoteHadLyrics = false;
        currentMartyria = null;
        currentMartyriaGlyph = null;
        i++;
        continue;
      }

      // Martyria note letter -> starts a new MartyriaElement
      if (info.kind === 'note') {
        inlineModeSigns = [];
        if (currentLineY == null || !isSameMusicLine(glyph.y, currentLineY)) {
          currentLineY = glyph.y;
          currentLineLyricY = null;
        }

        const martyria = new MartyriaElement();
        martyria.auto = false;
        martyria.note = info.neume as Note;
        if (pendingMeasureBarLeft != null) {
          martyria.measureBarLeft = pendingMeasureBarLeft;
          pendingMeasureBarLeft = null;
        }
        if (pendingTempoLeft != null) {
          martyria.tempoLeft = pendingTempoLeft;
          martyria.bpm = TempoElement.getDefaultBpm(pendingTempoLeft);
          pendingTempoLeft = null;
        }
        pendingVareia = false;
        pendingTimeNeume = null;

        // Detect right-aligned martyria at the trailing edge of the line.
        const nearTrailingMargin = rtl
          ? glyph.x < page.width * 0.22
          : glyph.x > page.width * 0.78;
        if (nearTrailingMargin) {
          const nextAnchor = findNextAnchorToken(i + 1);
          const nextIsOnSameLine =
            nextAnchor != null && isSameMusicLine(nextAnchor.glyph.y, glyph.y);
          if (!nextIsOnSameLine) {
            martyria.alignRight = true;
          }
        }

        elements.push(martyria);
        martyriaRecords.push({
          element: martyria,
          printedNote: martyria.note,
          printedRootSign: martyria.rootSign,
          printedScale: martyria.scale,
          hasPrecedingModeOrMartyria: hasModeOrMartyria,
        });
        hasModeOrMartyria = true;

        currentMartyria = martyria;
        currentMartyriaGlyph = glyph;
        currentNote = null;
        currentNoteGlyph = null;
        currentNoteHadLyrics = false;
        i++;
        continue;
      }

      // Martyria root sign
      if (info.kind === 'root') {
        if (currentMartyria != null) {
          const rootSign = info.neume as RootSign;
          currentMartyria.rootSign = rootSign;
          currentMartyria.scale = scaleFromRootSign(rootSign);
          const rec = martyriaRecords[martyriaRecords.length - 1];
          if (rec?.element === currentMartyria) {
            rec.printedRootSign = rootSign;
            rec.printedScale = currentMartyria.scale;
          }
        }
        i++;
        continue;
      }

      // Measure bar (Left, Right, or Above)
      if (info.kind === 'measureBar') {
        const bar = info.neume as MeasureBar;
        if (bar.endsWith('Above')) {
          if (currentNote != null && !currentNoteHadLyrics) {
            currentNote.measureBarLeft = bar;
          } else if (currentMartyria != null) {
            currentMartyria.measureBarLeft = bar;
          } else {
            pendingMeasureBarLeft = bar;
          }
          i++;
          continue;
        }

        const prevElement =
          !currentNoteHadLyrics && currentNote != null
            ? { el: currentNote, glyph: currentNoteGlyph! }
            : currentMartyria != null
              ? { el: currentMartyria, glyph: currentMartyriaGlyph! }
              : null;

        if (
          prevElement != null &&
          isSameMusicLine(glyph.y, prevElement.glyph.y)
        ) {
          const nextAnchor = findNextAnchorToken(i + 1);
          const nextOnSameLine =
            nextAnchor != null &&
            isSameMusicLine(nextAnchor.glyph.y, prevElement.glyph.y)
              ? nextAnchor.glyph
              : null;

          if (nextOnSameLine == null) {
            prevElement.el.measureBarRight = bar;
          } else {
            const distToPrev = rtl
              ? Math.abs(prevElement.glyph.x - (glyph.x + glyph.width))
              : Math.abs(
                  glyph.x - (prevElement.glyph.x + prevElement.glyph.width),
                );
            const distToNext = rtl
              ? Math.abs(glyph.x - (nextOnSameLine.x + nextOnSameLine.width))
              : Math.abs(nextOnSameLine.x - (glyph.x + glyph.width));
            if (distToPrev <= distToNext) {
              prevElement.el.measureBarRight = bar;
            } else {
              pendingMeasureBarLeft = bar;
            }
          }
        } else {
          pendingMeasureBarLeft = bar;
        }
        i++;
        continue;
      }

      // Tempo sign
      if (info.kind === 'tempo') {
        const tempoSign = info.neume as TempoSign;
        if (tempoSign.endsWith('Above') && currentMartyria != null) {
          currentMartyria.tempo = tempoSign;
          currentMartyria.bpm = TempoElement.getDefaultBpm(tempoSign);
          i++;
          continue;
        }

        if (
          currentMartyria != null &&
          currentMartyriaGlyph != null &&
          isSameMusicLine(glyph.y, currentMartyriaGlyph.y) &&
          Math.abs(
            glyph.x - (currentMartyriaGlyph.x + currentMartyriaGlyph.width),
          ) <=
            neumeSize * 1.2
        ) {
          currentMartyria.tempoRight = tempoSign;
          currentMartyria.bpm = TempoElement.getDefaultBpm(tempoSign);
          i++;
          continue;
        }

        // Check if this tempo sits tightly to the left of an upcoming martyria.
        const nextAnchor = findNextAnchorToken(i + 1);
        if (
          nextAnchor?.type === 'sbm' &&
          nextAnchor.info.kind === 'note' &&
          isSameMusicLine(glyph.y, nextAnchor.glyph.y) &&
          Math.abs(nextAnchor.glyph.x - (glyph.x + glyph.width)) <=
            neumeSize * 0.9
        ) {
          pendingTempoLeft = tempoSign;
          i++;
          continue;
        }

        resetCurrentElement();
        const tempo = new TempoElement();
        tempo.neume = tempoSign;
        tempo.bpm = TempoElement.getDefaultBpm(tempoSign);
        elements.push(tempo);
        i++;
        continue;
      }

      // Vareia: prefix in LTR, postfix in RTL
      if (info.kind === 'vocal' && info.neume === VocalExpressionNeume.Vareia) {
        if (rtl && currentNote != null && !currentNoteHadLyrics) {
          currentNote.vareia = true;
        } else {
          pendingVareia = true;
        }
        i++;
        continue;
      }

      // Time neumes (klasma/apli/dipli/tripli/tetrapli/koronis).
      // Detached klasma from MarkPlacement.ts can precede its quantitative neume.
      if (info.kind === 'time') {
        const timeNeume = info.neume as TimeNeume;
        if (timeNeume === TimeNeume.Koronis) {
          if (currentNote != null) {
            currentNote.koronis = true;
          }
          i++;
          continue;
        }

        const belongsToNext = this.isDetachedTimeForNextNote(
          tokens,
          i,
          glyph,
          currentNote,
          currentNoteGlyph,
          currentNoteHadLyrics,
          neumeSize,
        );
        if (belongsToNext) {
          pendingTimeNeume = timeNeume;
        } else if (currentNote != null) {
          currentNote.timeNeume = timeNeume;
        }
        i++;
        continue;
      }

      // Remaining marks attach to currentNote or currentMartyria.
      if (currentMartyria != null && info.kind === 'fthora') {
        if (currentMartyria.quantitativeNeume != null) {
          currentMartyria.quantitativeNeumeFthora = info.neume as Fthora;
        } else {
          currentMartyria.fthora = info.neume as Fthora;
        }
        i++;
        continue;
      }

      if (currentNote != null) {
        this.applyMarkToNote(currentNote, info);
      }
      i++;
    }

    return {
      elements,
      martyriaRecords,
      hasModeOrMartyria,
      inlineModeSigns,
    };
  }

  private isDetachedTimeForNextNote(
    tokens: Token[],
    index: number,
    glyph: PdfGlyph,
    currentNote: NoteElement | null,
    currentNoteGlyph: PdfGlyph | null,
    currentNoteHadLyrics: boolean,
    neumeSize: number,
  ): boolean {
    if (
      currentNote == null ||
      currentNoteGlyph == null ||
      currentNoteHadLyrics ||
      currentNote.timeNeume != null ||
      Math.abs(glyph.y - currentNoteGlyph.y) > neumeSize * 1.1
    ) {
      return true;
    }

    // Check if the immediate next token is a quantitative neume whose horizontal
    // center is much closer to this mark than currentNoteGlyph is.
    const next = tokens[index + 1];
    if (
      next?.type === 'sbm' &&
      next.info.kind === 'quantitative' &&
      Math.abs(next.glyph.y - currentNoteGlyph.y) <= neumeSize * 0.5
    ) {
      const markX = glyph.x + glyph.width / 2;
      const prevCenter = currentNoteGlyph.x + currentNoteGlyph.width / 2;
      const nextCenter = next.glyph.x + next.glyph.width / 2;
      if (Math.abs(markX - nextCenter) < Math.abs(markX - prevCenter)) {
        return true;
      }
    }

    return false;
  }

  private applyMarkToNote(note: NoteElement, info: NeumeInfo) {
    switch (info.kind) {
      case 'vocal':
        if (info.neume === VocalExpressionNeume.Cross_Top) {
          note.stavros = true;
        } else {
          note.vocalExpressionNeume = info.neume as VocalExpressionNeume;
        }
        break;
      case 'gorgon': {
        const gorgon = info.neume as GorgonNeume;
        if (gorgon.endsWith('Secondary')) {
          note.secondaryGorgonNeume = gorgon;
        } else {
          note.gorgonNeume = gorgon;
        }
        break;
      }
      case 'fthora': {
        const fthora = info.neume as Fthora;
        if (fthora.endsWith('Tertiary')) {
          note.tertiaryFthora = fthora;
        } else if (fthora.endsWith('Secondary')) {
          note.secondaryFthora = fthora;
        } else {
          note.fthora = fthora;
        }
        break;
      }
      case 'accidental': {
        const acc = info.neume as Accidental;
        if (acc.endsWith('Tertiary')) {
          note.tertiaryAccidental = acc;
        } else if (acc.endsWith('Secondary')) {
          note.secondaryAccidental = acc;
        } else {
          note.accidental = acc;
        }
        break;
      }
      case 'ison':
        note.ison = info.neume as Ison;
        break;
      case 'tie':
        note.tie = info.neume as Tie;
        break;
      case 'measureNumber':
        note.measureNumber = info.neume as MeasureNumber;
        break;
      case 'noteIndicator':
        note.noteIndicator = true;
        break;
    }
  }

  private parseModeKey(
    tokens: Token[],
    startIndex: number,
    pageWidth: number,
    neumeSize: number,
  ): { modeKey: ModeKeyElement; nextIndex: number } {
    const startGlyph = tokens[startIndex].glyph;
    const modeY = startGlyph.y;
    const modeSize = startGlyph.size || neumeSize;

    const parsed: ParsedModeKey = {
      isPlagal: false,
      isVarys: false,
      martyria: null,
      note: null,
      note2: null,
      fthoraAboveNote: null,
      fthoraAboveNote2: null,
      quantitativeNeumeAboveNote: null,
      quantitativeNeumeAboveNote2: null,
      quantitativeNeumeRight: null,
      fthoraAboveQuantitativeNeumeRight: null,
      tempo: null,
      tempoAlignRight: false,
      showAmbitus: false,
    };

    let inAmbitus = false;
    let i = startIndex + 1;

    while (i < tokens.length) {
      const token = tokens[i];
      if (Math.abs(token.glyph.y - modeY) > modeSize * 0.95) {
        break;
      }

      if (token.type === 'text') {
        const ch = token.glyph.text.trim();
        if (ch === '(') {
          inAmbitus = true;
          parsed.showAmbitus = true;
          i++;
          continue;
        }
        if (inAmbitus && (ch === '-' || ch === '–' || ch === '')) {
          i++;
          continue;
        }
        if (inAmbitus && ch === ')') {
          inAmbitus = false;
          i++;
          continue;
        }
        break;
      }

      const { info, glyph } = token;

      if (inAmbitus) {
        if (info.kind === 'note' || info.kind === 'root') {
          i++;
          continue;
        }
        inAmbitus = false;
      }

      if (info.kind === 'mode') {
        const sign = info.neume as ModeSign;
        if (sign === ModeSign.Ekhos) {
          break;
        } else if (sign === ModeSign.Plagal) {
          parsed.isPlagal = true;
        } else if (sign === ModeSign.Varys) {
          parsed.isVarys = true;
        } else if (MODE_NOTE_SIGNS.has(sign)) {
          if (parsed.note == null) {
            parsed.note = sign;
          } else {
            parsed.note2 = sign;
          }
        } else if (MODE_ABOVE_NEUMES.has(sign)) {
          if (parsed.note2 != null) {
            parsed.quantitativeNeumeAboveNote2 = sign;
          } else {
            parsed.quantitativeNeumeAboveNote = sign;
          }
        } else {
          parsed.martyria = sign;
        }
        i++;
        continue;
      }

      if (info.kind === 'quantitative') {
        parsed.quantitativeNeumeRight = info.neume as QuantitativeNeume;
        i++;
        continue;
      }

      if (info.kind === 'fthora') {
        const fthora = info.neume as Fthora;
        if (parsed.quantitativeNeumeRight != null) {
          parsed.fthoraAboveQuantitativeNeumeRight = fthora;
        } else if (parsed.note2 != null) {
          parsed.fthoraAboveNote2 = fthora;
        } else {
          parsed.fthoraAboveNote = fthora;
        }
        i++;
        continue;
      }

      if (info.kind === 'tempo') {
        parsed.tempo = info.neume as TempoSign;
        parsed.tempoAlignRight = glyph.x > pageWidth * 0.65;
        i++;
        continue;
      }

      break;
    }

    return {
      modeKey: buildModeKeyElement(parsed),
      nextIndex: i,
    };
  }

  private propagateHyphenMelismas(elements: ScoreElement[]) {
    let inHyphenMelisma = false;
    for (const element of elements) {
      if (element instanceof NoteElement) {
        if (element.lyrics !== '') {
          inHyphenMelisma = element.isMelisma && element.isHyphen;
        } else if (inHyphenMelisma) {
          element.isMelisma = true;
          element.isHyphen = true;
        }
      } else if (
        element instanceof ModeKeyElement ||
        element instanceof TextBoxElement ||
        element instanceof DropCapElement
      ) {
        inHyphenMelisma = false;
      }
    }
  }

  private reconcileMartyriae(
    elements: ScoreElement[],
    records: MartyriaRecord[],
  ) {
    if (records.length === 0) {
      return;
    }
    const pageSetup = new PageSetup();

    // First try making martyriae that follow a mode key or earlier martyria
    // automatic, keeping starting martyriae (with no preceding mode) manual.
    for (const rec of records) {
      if (rec.hasPrecedingModeOrMartyria) {
        rec.element.auto = true;
      }
    }

    LayoutService.calculateMartyriae(elements, pageSetup);

    for (const rec of records) {
      const m = rec.element;
      if (!rec.hasPrecedingModeOrMartyria) {
        if (m.rootSign !== rec.printedRootSign) {
          m.rootSignOverride = baseRootSign(rec.printedRootSign);
          m.rootSign = rec.printedRootSign;
        }
        continue;
      }

      const matchesAuto =
        !m.error &&
        m.note === rec.printedNote &&
        m.rootSign === rec.printedRootSign &&
        m.scale === rec.printedScale;

      if (!matchesAuto) {
        m.auto = false;
        m.note = rec.printedNote;
        m.scale = rec.printedScale;
        m.rootSign = rec.printedRootSign;
        LayoutService.calculateMartyriae(elements, pageSetup);
        if (m.rootSign !== rec.printedRootSign) {
          m.rootSignOverride = baseRootSign(rec.printedRootSign);
          LayoutService.calculateMartyriae(elements, pageSetup);
        }
      }
    }
  }

  private markPracticeUnitTitles(elements: ScoreElement[]) {
    const modeKeys = elements.filter((e) => e instanceof ModeKeyElement);
    if (modeKeys.length < 2) {
      return;
    }
    for (let i = 1; i < elements.length; i++) {
      const prev = elements[i - 1];
      if (
        elements[i] instanceof ModeKeyElement &&
        prev instanceof TextBoxElement &&
        prev.paragraphStyleId !== styles.Title
      ) {
        prev.paragraphStyleId = styles.Section;
        prev.runningMarkerRole = 'section';
      }
    }
  }
}
