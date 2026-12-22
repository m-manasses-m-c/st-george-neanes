import fs from 'node:fs';
import path from 'node:path';

import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';

import {
  DropCapElement,
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  TempoElement,
  TextBoxElement,
} from '@/models/Element';
import {
  Accidental,
  Fthora,
  GorgonNeume,
  Ison,
  MeasureBar,
  MeasureNumber,
  ModeSign,
  Note,
  QuantitativeNeume,
  RootSign,
  TempoSign,
  Tie,
  TimeNeume,
  VocalExpressionNeume,
} from '@/models/Neumes';
import { Scale, ScaleNote } from '@/models/Scales';
import {
  createPlaybackOptions,
  PlaybackService,
} from '@/services/audio/PlaybackService';
import { getPracticeUnits } from '@/services/audio/Practice';
import { NeumeMappingService } from '@/services/NeumeMappingService';
import { SaveService } from '@/services/SaveService';

import { isNeanesPdf, NeanesPdfConverter } from './NeanesPdfConverter';
import { extractPageGlyphs } from './PdfGlyphReader';
import { PdfImporter } from './PdfImporter';
import type { PdfGlyph, PdfPage } from './PdfPageModel';

async function readRealPdf(relativePath: string): Promise<PdfPage[]> {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const data = new Uint8Array(fs.readFileSync(fullPath));
  const loadingTask = pdfjs.getDocument({ data, fontExtraProperties: true });
  const document = await loadingTask.promise;
  const opNames = new Map<number, string>(
    Object.entries(pdfjs.OPS).map(([name, id]) => [id as number, name]),
  );

  try {
    const pages: PdfPage[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const operatorList = await page.getOperatorList();
      pages.push(
        extractPageGlyphs(operatorList, viewport, page.commonObjs, opNames),
      );
      page.cleanup();
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}

function loadByzx(relativePath: string) {
  const fullPath = path.resolve(process.cwd(), relativePath);
  return SaveService.LoadScoreFromJson(
    JSON.parse(fs.readFileSync(fullPath, 'utf8')),
  );
}

function sbm(
  neume: Parameters<typeof NeumeMappingService.getMapping>[0],
  x: number,
  y: number,
  font = 'Neanes',
  width = 20,
  size = 20,
): PdfGlyph {
  return {
    font,
    text: NeumeMappingService.getMapping(neume).text,
    x,
    y,
    size,
    width,
  };
}

function txt(
  text: string,
  x: number,
  y: number,
  size = 12,
  charWidth = 6,
  font = 'SourceSerif4-Regular',
): PdfGlyph[] {
  return [...text].map((ch, i) => ({
    font,
    text: ch,
    x: x + i * charWidth,
    y,
    size,
    width: charWidth,
  }));
}

function page(glyphs: PdfGlyph[]): PdfPage {
  return { width: 612, height: 792, glyphs };
}

describe('NeanesPdfConverter on exported example PDFs', () => {
  const importer = new PdfImporter();

  const standardExamples = [
    'English - Lord I Have Cried - First Mode',
    'English - Prosomia - With What Fair Crowns',
    'Greek - Resurrectional Apolytikion - First Mode',
    'Greek - Resurrectional Apolytikion - Second Mode',
    'Greek - Stathis Series - Let My Prayer',
    'Arabic - RTL - Resurrectional Apolytikion - Plagal of the Fourth Mode',
    'Rich Text',
  ];

  it.each(standardExamples)(
    'reads notes, martyriae, mode key, lyrics and playback from "%s.pdf"',
    async (name) => {
      const pages = await readRealPdf(`examples/${name}.pdf`);
      const original = loadByzx(`examples/${name}.byzx`);
      const result = importer.convertPages(pages);

      expect(isNeanesPdf(pages)).toBe(true);
      expect(result.unknownGlyphs).toEqual([]);

      const origNotes = original.staff.elements.filter(
        (e): e is NoteElement => e instanceof NoteElement,
      );
      const importedNotes = result.elements.filter(
        (e): e is NoteElement => e instanceof NoteElement,
      );

      expect(importedNotes.length).toBe(origNotes.length);
      expect(importedNotes.map((n) => n.quantitativeNeume)).toEqual(
        origNotes.map((n) => n.quantitativeNeume),
      );
      expect(importedNotes.map((n) => n.timeNeume)).toEqual(
        origNotes.map((n) => n.timeNeume),
      );
      expect(importedNotes.map((n) => n.gorgonNeume)).toEqual(
        origNotes.map((n) => n.gorgonNeume),
      );
      expect(importedNotes.map((n) => n.vareia)).toEqual(
        origNotes.map((n) => n.vareia),
      );
      expect(importedNotes.map((n) => n.vocalExpressionNeume)).toEqual(
        origNotes.map((n) => n.vocalExpressionNeume),
      );
      expect(importedNotes.map((n) => n.fthora)).toEqual(
        origNotes.map((n) => n.fthora),
      );
      expect(importedNotes.map((n) => n.accidental)).toEqual(
        origNotes.map((n) => n.accidental),
      );
      expect(importedNotes.map((n) => n.ison)).toEqual(
        origNotes.map((n) => n.ison),
      );
      expect(importedNotes.map((n) => n.measureNumber)).toEqual(
        origNotes.map((n) => n.measureNumber),
      );
      if (original.pageSetup.melkiteRtl) {
        // The macOS GeezaPro subset in this example PDF maps a few contextual
        // Arabic forms to U+0000 in its ToUnicode CMap, so verify the intact
        // syllables and lam-alef ligatures rather than those broken CMap slots.
        expect(importedNotes.slice(0, 6).map((n) => n.lyrics)).toEqual(
          origNotes.slice(0, 6).map((n) => n.lyrics),
        );
        expect(importedNotes[7].lyrics).toBe('ـلا');
        const alifMaddaIndex = origNotes.findIndex((n) => n.lyrics === 'الآ');
        expect(importedNotes[alifMaddaIndex].lyrics).toBe('الآ');
      } else if (
        origNotes.some((n) => n.isMelisma && n.lyrics === '' && !n.isHyphen) &&
        origNotes.some((n) => /[\u0370-\u03FF\u1F00-\u1FFF]/.test(n.lyrics))
      ) {
        // Greek melismata render repeated vowel text in the PDF on melisma
        // notes; verify every non-melisma syllable matches verbatim.
        for (let i = 0; i < origNotes.length; i++) {
          if (origNotes[i].lyrics !== '') {
            expect(importedNotes[i].lyrics).toBe(origNotes[i].lyrics);
          }
        }
      } else {
        expect(importedNotes.map((n) => n.lyrics)).toEqual(
          origNotes.map((n) => n.lyrics),
        );
      }

      const origMartyriae = original.staff.elements.filter(
        (e): e is MartyriaElement => e instanceof MartyriaElement,
      );
      const importedMartyriae = result.elements.filter(
        (e): e is MartyriaElement => e instanceof MartyriaElement,
      );
      expect(importedMartyriae.length).toBe(origMartyriae.length);
      expect(importedMartyriae.map((m) => [m.note, m.rootSign])).toEqual(
        origMartyriae.map((m) => [m.note, m.rootSign]),
      );

      const origModeKeys = original.staff.elements.filter(
        (e): e is ModeKeyElement => e instanceof ModeKeyElement,
      );
      const importedModeKeys = result.elements.filter(
        (e): e is ModeKeyElement => e instanceof ModeKeyElement,
      );
      expect(importedModeKeys.length).toBe(origModeKeys.length);
      expect(
        importedModeKeys.map((k) => [k.mode, k.scale, k.scaleNote, k.tempo]),
      ).toEqual(
        origModeKeys.map((k) => [k.mode, k.scale, k.scaleNote, k.tempo]),
      );

      if (original.pageSetup.melkiteRtl) {
        expect(result.pageSetup?.melkiteRtl).toBe(true);
        expect(result.pageSetup?.neumeDefaultFontFamily).toBe('NeanesRTL');
      }

      // Verify playback pitches and beat durations match the original score
      // (compare in beats so unprinted custom ModeKey BPM overrides do not
      // fail the comparison).
      const playback = new PlaybackService();
      const options = createPlaybackOptions();
      original.staff.elements.forEach((e, idx) => (e.index = idx));
      result.elements.forEach((e, idx) => (e.index = idx));
      const origEvents = playback.computePlaybackSequence(
        original.staff.elements,
        options,
        original.pageSetup.chrysanthineAccidentals,
      );
      const importedEvents = playback.computePlaybackSequence(
        result.elements,
        options,
        original.pageSetup.chrysanthineAccidentals,
      );
      expect(importedEvents.length).toBe(origEvents.length);
      for (let i = 0; i < origEvents.length; i++) {
        expect(importedEvents[i].duration * importedEvents[i].bpm).toBeCloseTo(
          origEvents[i].duration * origEvents[i].bpm,
          5,
        );
        if (origEvents[i].frequency != null) {
          expect(importedEvents[i].frequency).toBeCloseTo(
            origEvents[i].frequency!,
            2,
          );
        }
      }
    },
  );

  it('reads Custom Mode Key Demo.pdf notes and martyriae cleanly', async () => {
    const pages = await readRealPdf('examples/Custom Mode Key Demo.pdf');
    const original = loadByzx('examples/Custom Mode Key Demo.byzx');
    const result = importer.convertPages(pages);

    expect(result.unknownGlyphs).toEqual([]);

    const origNotes = original.staff.elements.filter(
      (e): e is NoteElement => e instanceof NoteElement,
    );
    const importedNotes = result.elements.filter(
      (e): e is NoteElement => e instanceof NoteElement,
    );
    expect(importedNotes.length).toBe(origNotes.length);
    expect(importedNotes.map((n) => n.quantitativeNeume)).toEqual(
      origNotes.map((n) => n.quantitativeNeume),
    );

    // Custom Mode Key Demo also embeds 3 martyriae inline inside RichTextBox
    // custom mode key headings in addition to the 7 staff martyriae.
    const origMartyriae = original.staff.elements.filter(
      (e): e is MartyriaElement => e instanceof MartyriaElement,
    );
    const importedMartyriae = result.elements.filter(
      (e): e is MartyriaElement => e instanceof MartyriaElement,
    );
    expect(importedMartyriae.length).toBeGreaterThanOrEqual(
      origMartyriae.length,
    );
    for (const m of origMartyriae) {
      expect(
        importedMartyriae.some(
          (imp) => imp.note === m.note && imp.rootSign === m.rootSign,
        ),
      ).toBe(true);
    }
  });
});

describe('NeanesPdfConverter unit cases', () => {
  const converter = new NeanesPdfConverter();
  const importer = new PdfImporter();

  it('reads detached time marks, secondary/tertiary marks, ties, koronis, stavros and tempos', () => {
    const result = converter.convert([
      page([
        sbm(TempoSign.Quick, 70, 160, 'Neanes', 10),
        sbm(MeasureBar.MeasureBarRight, 95, 160, 'Neanes', 2),
        sbm(VocalExpressionNeume.Vareia, 100, 160, 'Neanes', 10),
        // Detached klasma rendered before the base quantitative neume
        sbm(TimeNeume.Klasma_Top, 118, 154, 'Neanes', 0),
        sbm(QuantitativeNeume.OligonPlusKentemata, 112, 160, 'Neanes', 26),
        sbm(VocalExpressionNeume.Cross_Top, 120, 152, 'Neanes', 0),
        sbm(TimeNeume.Koronis, 120, 148, 'Neanes', 0),
        sbm(GorgonNeume.Gorgon_Top, 125, 156, 'Neanes', 0),
        sbm(GorgonNeume.DigorgonSecondary, 115, 156, 'Neanes', 0),
        sbm(Fthora.DiatonicPa_Top, 125, 150, 'Neanes', 0),
        sbm(Fthora.SoftChromaticThi_TopSecondary, 115, 150, 'Neanes', 0),
        sbm(Fthora.HardChromaticPa_TopTertiary, 120, 146, 'Neanes', 0),
        sbm(Accidental.Sharp_2_Left, 110, 158, 'Neanes', 0),
        sbm(Accidental.Flat_2_RightSecondary, 130, 158, 'Neanes', 0),
        sbm(Accidental.Sharp_4_LeftTertiary, 120, 158, 'Neanes', 0),
        sbm(Ison.Pa, 120, 145, 'Neanes', 0),
        sbm(MeasureNumber.Three, 120, 142, 'Neanes', 0),
        sbm(Tie.YfenAbove, 120, 154, 'Neanes', 0),
        sbm(MeasureBar.MeasureBarDouble, 140, 160, 'Neanes', 2),
      ]),
    ]);

    expect(result.elements[0]).toBeInstanceOf(TempoElement);
    expect((result.elements[0] as TempoElement).neume).toBe(TempoSign.Quick);

    const note = result.elements[1] as NoteElement;
    expect(note).toBeInstanceOf(NoteElement);
    expect(note.quantitativeNeume).toBe(QuantitativeNeume.OligonPlusKentemata);
    expect(note.vareia).toBe(true);
    expect(note.timeNeume).toBe(TimeNeume.Klasma_Top);
    expect(note.stavros).toBe(true);
    expect(note.koronis).toBe(true);
    expect(note.gorgonNeume).toBe(GorgonNeume.Gorgon_Top);
    expect(note.secondaryGorgonNeume).toBe(GorgonNeume.DigorgonSecondary);
    expect(note.fthora).toBe(Fthora.DiatonicPa_Top);
    expect(note.secondaryFthora).toBe(Fthora.SoftChromaticThi_TopSecondary);
    expect(note.tertiaryFthora).toBe(Fthora.HardChromaticPa_TopTertiary);
    expect(note.accidental).toBe(Accidental.Sharp_2_Left);
    expect(note.secondaryAccidental).toBe(Accidental.Flat_2_RightSecondary);
    expect(note.tertiaryAccidental).toBe(Accidental.Sharp_4_LeftTertiary);
    expect(note.ison).toBe(Ison.Pa);
    expect(note.measureNumber).toBe(MeasureNumber.Three);
    expect(note.tie).toBe(Tie.YfenAbove);
    expect(note.measureBarLeft).toBe(MeasureBar.MeasureBarRight);
    expect(note.measureBarRight).toBe(MeasureBar.MeasureBarDouble);
  });

  it('preserves a starting manual martyria without fabricating a mode key', () => {
    const result = converter.convert([
      page([
        sbm(Note.Vou, 72, 160, 'Neanes', 8),
        sbm(RootSign.Squiggle, 74, 168, 'Neanes', 0),
        sbm(QuantitativeNeume.Ison, 100, 160, 'Neanes', 26),
        sbm(QuantitativeNeume.Oligon, 130, 160, 'Neanes', 26),
      ]),
    ]);

    expect(result.elements.some((e) => e instanceof ModeKeyElement)).toBe(
      false,
    );
    const martyria = result.elements[0] as MartyriaElement;
    expect(martyria).toBeInstanceOf(MartyriaElement);
    expect(martyria.auto).toBe(false);
    expect(martyria.note).toBe(Note.Vou);
    expect(martyria.scale).toBe(Scale.HardChromatic);
    expect(martyria.rootSign).toBe(RootSign.Squiggle);
  });

  it('reads ModeKey with ambitus and rhythm-only lesson units', () => {
    const result = converter.convert([
      page([
        ...txt('Lesson 1', 260, 90, 20, 10),
        ...txt('1', 72, 120, 14, 7),
        sbm(ModeSign.Ekhos, 260, 145, 'Neanes', 30),
        sbm(ModeSign.AlphaWithHypsili, 290, 145, 'Neanes', 18),
        sbm(ModeSign.Pa, 308, 145, 'Neanes', 24),
        ...txt('(', 480, 137, 14, 5),
        sbm(Note.Ni, 486, 137, 'Neanes', 8),
        sbm(RootSign.Delta, 488, 143, 'Neanes', 0),
        ...txt('-', 500, 137, 14, 5),
        sbm(Note.Ke, 506, 137, 'Neanes', 8),
        sbm(RootSign.Alpha, 508, 143, 'Neanes', 0),
        ...txt(')', 520, 137, 14, 5),
        sbm(QuantitativeNeume.Ison, 72, 180, 'Neanes', 26),
        ...txt('#1', 72, 220, 14, 7),
        ...txt('Rhythm only', 260, 245, 12, 6),
        sbm(QuantitativeNeume.Oligon, 72, 280, 'Neanes', 26),
      ]),
    ]);

    expect(result.elements[0]).toBeInstanceOf(TextBoxElement);
    const modeKeys = result.elements.filter(
      (e): e is ModeKeyElement => e instanceof ModeKeyElement,
    );
    expect(modeKeys).toHaveLength(2);
    expect(modeKeys[0].mode).toBe(1);
    expect(modeKeys[0].scaleNote).toBe(ScaleNote.Pa);
    expect(modeKeys[0].showAmbitus).toBe(true);
    expect(modeKeys[1].rhythmOnly).toBe(true);

    const units = getPracticeUnits(result.elements);
    expect(units.map((u) => u.title)).toEqual(['1', '#1']);
  });

  it('recognizes SBMuFL PDFs even when a browser renames the font to OTS-derived-font', () => {
    const pages = [
      page([
        sbm(QuantitativeNeume.Ison, 100, 160, 'OTS-derived-font', 26),
        sbm(QuantitativeNeume.Oligon, 130, 160, 'OTS-derived-font', 26),
      ]),
    ];

    expect(isNeanesPdf(pages)).toBe(true);
    const result = importer.convertPages(pages);
    expect(result.noteCount).toBe(2);
  });

  it('keeps drop caps and still routes EZ PDFs to EzPdfConverter', () => {
    const neanesPages = [
      page([
        ...txt('A', 72, 180, 48, 30),
        sbm(QuantitativeNeume.Ison, 110, 160, 'Neanes', 26),
        ...txt('men', 112, 180, 12, 6),
      ]),
    ];
    const neanesResult = importer.convertPages(neanesPages);
    expect(neanesResult.elements[0]).toBeInstanceOf(DropCapElement);
    expect((neanesResult.elements[0] as DropCapElement).content).toBe('A');

    const ezPages = [
      page([
        {
          font: 'EZ Psaltica',
          text: String.fromCodePoint(0xf000 + '1'.charCodeAt(0)),
          x: 100,
          y: 200,
          size: 22,
          width: 0,
        },
      ]),
    ];
    expect(isNeanesPdf(ezPages)).toBe(false);
    const ezResult = importer.convertPages(ezPages);
    expect(ezResult.noteCount).toBe(1);
    expect((ezResult.elements[0] as NoteElement).quantitativeNeume).toBe(
      QuantitativeNeume.Oligon,
    );
  });

  it.each([
    ['Goudy Initialen', 'O', 'O', 24],
    ['GoudyInitialen', 't', 'T', 18],
    ['ABCDEF+GoudyInitialenBT', 'A', 'A', 22],
    ['PFGoudyInitials', 'Τ', 'Τ', 25],
    ['GoudyInitialen-Regular', '\uF041', 'A', 20],
  ])(
    'recognizes %s drop caps even below the 1.35x size threshold without swallowing into lyrics or text boxes',
    (font, glyphText, expected, size) => {
      const result = converter.convert([
        page([
          ...txt('Troparion', 260, 148, 14, 7, 'SourceSerif4-Regular'),
          {
            font,
            text: glyphText,
            x: 72,
            y: 160,
            size,
            width: size,
          },
          sbm(QuantitativeNeume.Ison, 110, 160, 'Neanes', 26),
          ...txt('ord', 112, 180, 12, 6),
        ]),
      ]);

      expect(result.unknownGlyphs).toEqual([]);
      expect(result.elements[0]).toBeInstanceOf(TextBoxElement);
      expect((result.elements[0] as TextBoxElement).content).toBe('Troparion');
      expect(result.elements[1]).toBeInstanceOf(DropCapElement);
      const dropCap = result.elements[1] as DropCapElement;
      expect(dropCap.content).toBe(expected);
      expect(dropCap.fontFamily).toBeNull();
      expect(result.elements[2]).toBeInstanceOf(NoteElement);
      expect((result.elements[2] as NoteElement).lyrics).toBe('ord');
    },
  );

  it('keeps mid-page Goudy Initialen drop caps separate from preceding note lyrics', () => {
    const result = converter.convert([
      page([
        {
          font: 'Goudy Initialen',
          text: 'L',
          x: 72,
          y: 160,
          size: 24,
          width: 24,
        },
        sbm(QuantitativeNeume.Ison, 110, 160, 'Neanes', 26),
        ...txt('ord', 112, 180, 12, 6),
        // Second hymn starts with a small Goudy Initialen drop cap near the lyric band
        {
          font: 'ABCDEF+GoudyInitialenBT',
          text: 'g',
          x: 72,
          y: 230,
          size: 16,
          width: 16,
        },
        sbm(QuantitativeNeume.Oligon, 110, 230, 'Neanes', 26),
        ...txt('lory', 112, 250, 12, 6),
      ]),
    ]);

    expect(
      result.elements.map((e) =>
        e instanceof DropCapElement
          ? `DC:${e.content}`
          : e instanceof NoteElement
            ? `N:${e.lyrics}`
            : e.elementType,
      ),
    ).toEqual(['DC:L', 'N:ord', 'DC:G', 'N:lory']);
  });

  it('does not treat Goudy Old Style lyrics as drop caps', () => {
    const result = converter.convert([
      page([
        sbm(QuantitativeNeume.Ison, 110, 160, 'Neanes', 26),
        ...txt('Amen', 112, 180, 12, 6, 'Goudy Old Style'),
      ]),
    ]);

    expect(result.elements).toHaveLength(1);
    expect(result.elements[0]).toBeInstanceOf(NoteElement);
    expect((result.elements[0] as NoteElement).lyrics).toBe('Amen');
  });

  it('recognizes Goudy Initialen drop caps in Melkite RTL scores', () => {
    const result = converter.convert([
      page([
        {
          font: 'Goudy Initialen',
          text: 'a',
          x: 500,
          y: 160,
          size: 22,
          width: 22,
        },
        sbm(QuantitativeNeume.Ison, 460, 160, 'NeanesRTL', 26),
        ...txt('men', 460, 180, 12, 6),
      ]),
    ]);

    expect(result.pageSetup?.melkiteRtl).toBe(true);
    expect(result.elements[0]).toBeInstanceOf(DropCapElement);
    expect((result.elements[0] as DropCapElement).content).toBe('A');
    expect(result.elements[1]).toBeInstanceOf(NoteElement);
    expect((result.elements[1] as NoteElement).lyrics).toBe('men');
  });
});
