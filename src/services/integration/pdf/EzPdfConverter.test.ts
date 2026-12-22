import { describe, expect, it } from 'vitest';

import {
  DropCapElement,
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  TextBoxElement,
} from '@/models/Element';
import {
  GorgonNeume,
  Ison,
  MeasureBar,
  Note,
  QuantitativeNeume,
  RootSign,
  TimeNeume,
} from '@/models/Neumes';
import { getNeumeValue } from '@/models/NeumeValues';
import { BUILT_IN_PARAGRAPH_STYLE_IDS as styles } from '@/models/ParagraphStyle';
import { Scale, ScaleNote } from '@/models/Scales';
import { Score } from '@/models/Score';
import type { NoteAtomNode } from '@/services/audio/AnalysisService';
import { AnalysisService, NodeType } from '@/services/audio/AnalysisService';
import {
  createPlaybackOptions,
  PlaybackService,
} from '@/services/audio/PlaybackService';
import { getPracticeUnits } from '@/services/audio/Practice';
import {
  MusicXmlExporter,
  MusicXmlExporterOptions,
} from '@/services/integration/MusicXmlExporter';
import { SaveService } from '@/services/SaveService';

import {
  alignSyllables,
  EzPdfConverter,
  isDropCapFont,
  isGoudyInitialenFont,
  normalizeDropCapContent,
  scaleFromRootSign,
} from './EzPdfConverter';
import type { PdfGlyph, PdfPage } from './PdfPageModel';

// Coordinates below are taken from a real Word document typeset with the EZ
// fonts: neumes at 21.96pt on a baseline, lyrics at 12pt about 14pt below.
const NEUME_SIZE = 21.96;
const BASELINE = 262.58;
const LYRIC_BASELINE = 276.6;

/** A character in one of the EZ fonts, typed with keyboard key `key`. */
function ez(font: string, key: string, x: number, y = BASELINE): PdfGlyph {
  return {
    font,
    text: String.fromCodePoint(0xf000 + key.charCodeAt(0)),
    x,
    y,
    size: NEUME_SIZE,
    width: 0,
  };
}

/** A run of lyric text starting at x, each character `charWidth` wide. */
function lyric(text: string, x: number, charWidth = 6): PdfGlyph[] {
  return [...text].map((c, i) => ({
    font: 'EZOmega',
    text: c,
    x: x + i * charWidth,
    y: LYRIC_BASELINE,
    size: 12,
    width: charWidth,
  }));
}

function page(glyphs: PdfGlyph[]): PdfPage {
  return { width: 595.32, height: 841.92, glyphs };
}

function notes(elements: unknown[]) {
  return elements.filter((e): e is NoteElement => e instanceof NoteElement);
}

describe('EzPdfConverter', () => {
  const converter = new EzPdfConverter();

  it('reads notes, their marks and their lyrics', () => {
    const result = converter.convert([
      page([
        ez('EZ Psaltica', '3', 106.82), // oligon with kentima above
        ez('EZ Special-II', 'B', 140.06), // ison indicator Vou over it
        ez('EZ Psaltica', 'z', 140.06), // klasma under it
        ez('EZ Psaltica', '@', 140.18), // elafron
        ez('EZ Psaltica', '`', 167.54), // kentimata on its own
        ez('EZ Psaltica', '0', 183.74), // ison
        ez('EZ Psaltica', 'a', 217.25), // klasma over the ison
        ...lyric('s', 119.1, 4.6),
        ...lyric('An', 150.3),
        ...lyric('–', 168),
        ...lyric('an', 178),
        ...lyric(' -', 190.4, 3.3),
        ...lyric('jos', 197.1, 4.8),
      ]),
    ]);

    const [first, second, third, fourth] = notes(result.elements);

    expect(result.noteCount).toBe(4);
    expect(result.unknownGlyphs).toEqual([]);

    expect(first.quantitativeNeume).toBe(
      QuantitativeNeume.OligonPlusKentimaAbove,
    );
    expect(first.timeNeume).toBe(TimeNeume.Klasma_Bottom);
    expect(first.ison).toBe(Ison.Vou);
    expect(first.lyrics).toBe('s');

    expect(second.quantitativeNeume).toBe(QuantitativeNeume.Elaphron);
    expect(second.lyrics).toBe('An');

    expect(third.quantitativeNeume).toBe(QuantitativeNeume.Kentemata);
    expect(third.lyrics).toBe('an');

    expect(fourth.quantitativeNeume).toBe(QuantitativeNeume.Ison);
    expect(fourth.timeNeume).not.toBeNull();
    expect(fourth.lyrics).toBe('jos');
  });

  it('builds martyria from the note letter, root sign and dots', () => {
    const result = converter.convert([
      page([
        ez('EZ Psaltica', '1', 60),
        ez('EZ Psaltica', 'b', 111.98), // martyria note Vou
        ez('EZ Psaltica', 'B', 127.46), // root sign legetos
        ez('EZ Psaltica', '1', 140),
        ez('EZ Psaltica', 'm', 276.77), // martyria note Di (low variant)
        ez('EZ Psaltica', '<', 292.97), // dots
        ez('EZ Psaltica', 'C', 292.97), // root sign delta
      ]),
    ]);

    const martyria = result.elements.filter(
      (e): e is MartyriaElement => e instanceof MartyriaElement,
    );

    expect(martyria).toHaveLength(2);
    expect(martyria[0].note).toBe(Note.Vou);
    expect(martyria[0].rootSign).toBe(RootSign.Legetos);
    expect(martyria[0].auto).toBe(false);
    // EZ draws Di the same in every octave; the dotted delta (not its low
    // form) puts it in the middle octave.
    expect(martyria[1].note).toBe(Note.Thi);
    expect(martyria[1].rootSign).toBe(RootSign.DeltaDotted);
  });

  it('gives the score a mode key that leads to its first martyria', () => {
    const result = converter.convert([
      page([
        ez('EZ Psaltica', '1', 60), // oligon: one step up
        ez('EZ Psaltica', 'b', 111.98), // martyria Vou
        ez('EZ Psaltica', 'B', 127.46), // root sign legetos
      ]),
    ]);

    const modeKey = result.elements[0] as ModeKeyElement;

    expect(modeKey).toBeInstanceOf(ModeKeyElement);
    expect(modeKey.scaleNote).toBe(ScaleNote.Pa);
    expect(modeKey.scale).toBe(Scale.Diatonic);
  });

  it('picks the mode key template named by the mode heading', () => {
    const heading = 144;
    const result = converter.convert([
      page([
        ez('EZ Special-II', 'h', 255.8, heading), // the word "Echos"
        ez('EZ Psaltica', 'n', 284.3, heading),
        ez('EZ Psaltica', 'B', 299.6, heading), // legetos
        ez('EZ Oxeia', 'B', 318.3, heading), // "Vou"
        ez('EZ Psaltica', '0', 60), // ison: stays on the starting note
        ez('EZ Psaltica', 'b', 111.98), // martyria Vou
        ez('EZ Psaltica', 'B', 127.46),
      ]),
    ]);

    const modeKey = result.elements[0] as ModeKeyElement;

    // Mode 4 legetos on Vou, not the other templates that start on Vou.
    expect(modeKey.templateId).toBe(404);
    expect(modeKey.mode).toBe(4);
    expect(modeKey.scaleNote).toBe(ScaleNote.Vou);
  });

  it('keeps each martyria in the octave the melody has reached', () => {
    const result = converter.convert([
      page([
        ez('EZ Psaltica', 'b', 60), // martyria Vou
        ez('EZ Psaltica', 'B', 75.48),
        ez('EZ Psaltica', '1', 100), // up to Ga
        ez('EZ Psaltica', '1', 133.3), // up to Di
        ez('EZ Psaltica', 'm', 180), // martyria Di, the low-looking glyph
        ez('EZ Psaltica', 'C', 196.2), // plain delta root
      ]),
    ]);

    const martyria = result.elements.filter(
      (e): e is MartyriaElement => e instanceof MartyriaElement,
    );

    expect(martyria[1].note).toBe(Note.Thi);
  });

  it('reads a kentima typed beside the end of an oligon as two steps', () => {
    const result = converter.convert([
      page([ez('EZ Psaltica', '1', 100), ez('EZ Psaltica', '~', 139.5)]),
    ]);

    const [note] = notes(result.elements);

    expect(note.quantitativeNeume).toBe(QuantitativeNeume.OligonPlusKentima);
    expect(getNeumeValue(note.quantitativeNeume)).toBe(2);
  });

  it('splits a two-note neume when each note has its own syllable', () => {
    const glyphs = [ez('EZ Psaltica', 'o', 321.31)]; // oligon, kentimata below

    const together = converter.convert([
      page([...glyphs, ...lyric('tra', 330)]),
    ]);
    expect(notes(together.elements).map((n) => n.quantitativeNeume)).toEqual([
      QuantitativeNeume.KentemataPlusOligon,
    ]);
    expect(notes(together.elements)[0].lyrics).toBe('tra');

    const split = converter.convert([
      page([...glyphs, ...lyric('tra', 321), ...lyric('a', 345)]),
    ]);
    expect(
      notes(split.elements).map((n) => [n.quantitativeNeume, n.lyrics]),
    ).toEqual([
      [QuantitativeNeume.Kentemata, 'tra'],
      [QuantitativeNeume.Oligon, 'a'],
    ]);
  });

  it('splits a running elafron into notes with the same pitch and rhythm', () => {
    const result = converter.convert([
      page([
        ez('EZ Psaltica', '_', 483.1),
        ...lyric('tra', 483),
        ...lyric('a', 515),
      ]),
    ]);

    const split = notes(result.elements);

    expect(
      split.map((n) => [n.quantitativeNeume, n.gorgonNeume, n.lyrics]),
    ).toEqual([
      [QuantitativeNeume.Apostrophos, GorgonNeume.Gorgon_Top, 'tra'],
      [QuantitativeNeume.Apostrophos, null, 'a'],
    ]);
    // Together they descend as far as the running elafron does.
    expect(
      split.reduce((sum, n) => sum + getNeumeValue(n.quantitativeNeume)!, 0),
    ).toBe(getNeumeValue(QuantitativeNeume.RunningElaphron));
  });

  it('keeps a split gorgon where the unsplit neume would play it', () => {
    // From a real score: "que-e-o-o-os". The digorgon is drawn over the
    // oligon, then a running elafron brings its own gorgon.
    const result = converter.convert([
      page([
        ez('EZ Psaltica', 'o', 276.5), // oligon, kentimata below
        ez('EZ Psaltica', 'd', 309.8), // digorgon over it
        ez('EZ Psaltica', '!', 309.9), // apostrofos
        ez('EZ Psaltica', '_', 329.0), // running elafron
        ...lyric('que', 276),
        ...lyric('e', 300),
        ...lyric('o', 315),
        ...lyric('o', 337),
        ...lyric('os', 352),
      ]),
    ]);

    expect(
      notes(result.elements).map((n) => [
        n.quantitativeNeume,
        n.gorgonNeume,
        n.lyrics,
      ]),
    ).toEqual([
      [QuantitativeNeume.Kentemata, GorgonNeume.Digorgon, 'que'],
      [QuantitativeNeume.Oligon, null, 'e'],
      [QuantitativeNeume.Apostrophos, null, 'o'],
      [QuantitativeNeume.Apostrophos, GorgonNeume.Gorgon_Top, 'o'],
      [QuantitativeNeume.Apostrophos, null, 'os'],
    ]);

    // Every note still lasts a positive time, so playback never goes back.
    result.elements.forEach((e, i) => (e.index = i));
    const durations = AnalysisService.analyze(result.elements, false)
      .filter((n): n is NoteAtomNode => n.nodeType === NodeType.NoteAtomNode)
      .map((n) => n.duration);

    expect(durations.every((d) => d > 0)).toBe(true);
  });

  it('turns a large letter in a text font into a drop cap', () => {
    const result = converter.convert([
      page([
        {
          font: 'PFGoudyInitials',
          text: 'O',
          x: 36,
          y: BASELINE,
          size: 80,
          width: 70,
        },
        ez('EZ Psaltica', '1', 106.82),
        ...lyric('s', 119.1),
      ]),
    ]);

    expect(result.elements[0]).toBeInstanceOf(DropCapElement);
    expect((result.elements[0] as DropCapElement).content).toBe('O');
    expect((result.elements[0] as DropCapElement).fontFamily).toBeNull();
    expect(notes(result.elements)[0].lyrics).toBe('s');
  });

  it.each([
    ['Goudy Initialen', 'O', 'O', 36],
    ['GoudyInitialen', 't', 'T', 32],
    ['ABCDEF+GoudyInitialenBT', 'A', 'A', 24],
    ['ABCDEE+GoudyInitialenStd-Regular', 'g', 'G', 40],
    ['GoudyInitialenLT,Bold', '\uF042', 'B', 30],
    ['PFGoudyInitials', 'Ο', 'Ο', 38],
    ['ABCDEF+PFGoudyInitials-Regular', 'Τ', 'Τ', 28],
  ])(
    'recognizes %s drop caps even at moderate sizes (<= 2x neume size) and excludes them from lyrics',
    (font, glyphText, expected, size) => {
      const result = converter.convert([
        page([
          {
            font,
            text: glyphText,
            x: 36,
            y: LYRIC_BASELINE,
            size,
            width: size,
          },
          {
            font,
            text: ' ',
            x: 36 + size,
            y: LYRIC_BASELINE,
            size,
            width: 8,
          },
          ez('EZ Psaltica', '1', 106.82),
          ...lyric('s', 119.1),
        ]),
      ]);

      expect(result.elements[0]).toBeInstanceOf(DropCapElement);
      const dropCap = result.elements[0] as DropCapElement;
      expect(dropCap.content).toBe(expected);
      expect(dropCap.fontFamily).toBeNull();
      expect(
        result.elements.filter((e) => e instanceof DropCapElement),
      ).toHaveLength(1);
      expect(notes(result.elements)[0].lyrics).toBe('s');
    },
  );

  it('places multi-line and mid-page Goudy Initialen drop caps before their musical lines', () => {
    const line1 = 200;
    const line2 = 260;
    const line3 = 340;
    const result = converter.convert([
      page([
        // 2-line drop cap spanning lines 1 and 2 (baseline near line 2 lyrics)
        {
          font: 'Goudy Initialen',
          text: 'O',
          x: 36,
          y: line2 + 14,
          size: 80,
          width: 70,
        },
        ez('EZ Psaltica', '1', 120, line1),
        ...lyric('ne', 125).map((g) => ({ ...g, y: line1 + 14 })),
        ez('EZ Psaltica', '0', 120, line2),
        ...lyric('two', 125).map((g) => ({ ...g, y: line2 + 14 })),
        // Second hymn on line 3 with moderate-sized Goudy Initialen drop cap
        {
          font: 'ABCDEF+GoudyInitialenBT',
          text: 'g',
          x: 36,
          y: line3 + 14,
          size: 36,
          width: 34,
        },
        // Synthetic-bold overprint duplicate should not produce "GG"
        {
          font: 'ABCDEF+GoudyInitialenBT',
          text: 'g',
          x: 36.5,
          y: line3 + 14,
          size: 36,
          width: 34,
        },
        ez('EZ Psaltica', '1', 120, line3),
        ...lyric('lory', 125).map((g) => ({ ...g, y: line3 + 14 })),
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
    ).toEqual(['DC:O', 'N:ne', 'N:two', 'DC:G', 'N:lory']);
  });

  it('places a mid-line Goudy Initialen drop cap before the note it introduces', () => {
    const result = converter.convert([
      page([
        ez('EZ Psaltica', '0', 60),
        ...lyric('end', 60),
        {
          font: 'GoudyInitialen',
          text: 'h',
          x: 160,
          y: BASELINE,
          size: 30,
          width: 28,
        },
        ez('EZ Psaltica', '1', 200),
        ...lyric('oly', 200),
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
    ).toEqual(['N:end', 'DC:H', 'N:oly']);
  });

  it('does not treat non-initial Goudy text fonts as drop caps', () => {
    const result = converter.convert([
      page([
        ez('EZ Psaltica', '0', 100),
        ...lyric('Amen', 100).map((g) => ({ ...g, font: 'Goudy Old Style' })),
      ]),
    ]);

    expect(result.elements.some((e) => e instanceof DropCapElement)).toBe(
      false,
    );
    expect(notes(result.elements)[0].lyrics).toBe('Amen');
  });

  it('reads characters from the rest of the EZ font package', () => {
    const result = converter.convert([
      page([
        ez('EZ Oxeia', '@', 100), // oxeia with elafron
        ez('EZ Special-I', '5', 140), // gorgon over oligon, yporroi, kentimata
        ez('EZ Psaltica', '1', 180),
        ez('EZ Psaltica', 'D', 214), // plain digorgon, drawn back over it
      ]),
    ]);

    expect(result.unknownGlyphs).toEqual([]);
    expect(
      notes(result.elements).map((n) => [n.quantitativeNeume, n.gorgonNeume]),
    ).toEqual([
      [QuantitativeNeume.OligonPlusElaphron, null],
      [
        QuantitativeNeume.OligonPlusHyporoePlusKentemata,
        GorgonNeume.Gorgon_Top,
      ],
      [QuantitativeNeume.Oligon, GorgonNeume.Digorgon],
    ]);
  });

  it('keeps the barlines typed between notes', () => {
    const { elements } = converter.convert([
      page([
        ez('EZ Psaltica', '0', 100),
        ez('EZ Psaltica', 'J', 134.2),
        ez('EZ Psaltica', '0', 150),
        ez('EZ Psaltica', '0', 190),
        ...lyric('a', 110),
        ...lyric('b', 160),
        ...lyric('c', 200),
      ]),
    ]);

    expect(notes(elements).map((note) => note.measureBarRight)).toEqual([
      MeasureBar.MeasureBarRight,
      null,
      null,
    ]);
  });

  it('reads the signs shared by the EZ RtL Psalt and EZ Psaltica fonts', () => {
    const convert = (font: string) =>
      new EzPdfConverter().convert([
        page([
          ez(font, '4', 106.67),
          ez(font, 'J', 140.9),
          ez(font, '3', 144.02),
          ez(font, 'z', 177.98),
          ...lyric('a', 120),
          ...lyric('vir', 152),
        ]),
      ]);

    const result = convert('EZ RtL Psalt');

    expect(result.unknownGlyphs).toEqual([]);
    expect(
      notes(result.elements).map((note) => note.quantitativeNeume),
    ).toEqual([
      QuantitativeNeume.OligonPlusHypsiliRight,
      QuantitativeNeume.OligonPlusKentimaAbove,
    ]);
    expect(notes(result.elements)[1].timeNeume).toBe(TimeNeume.Klasma_Bottom);
    expect(convert('EZ RtL Psalt 2').unknownGlyphs).not.toEqual([]);
  });

  it('reports EZ characters it does not know and finds no notes in plain text', () => {
    const result = converter.convert([
      page([ez('EZ Psaltica', 'é', 100), ...lyric('Hello', 100)]),
    ]);

    expect(result.noteCount).toBe(0);
    expect(result.unknownGlyphs).toEqual(["EZ Psaltica 'é'"]);
  });
});

describe('scaleFromRootSign', () => {
  it.each([
    [RootSign.Legetos, Scale.Diatonic],
    [RootSign.DeltaDottedLow, Scale.Diatonic],
    [RootSign.Tilt, Scale.HardChromatic],
    [RootSign.SquiggleLow, Scale.HardChromatic],
    [RootSign.SoftChromaticPaRootSign, Scale.SoftChromatic],
    [RootSign.Zygos, Scale.Zygos],
  ])('%s belongs to %s', (rootSign, scale) => {
    expect(scaleFromRootSign(rootSign)).toBe(scale);
  });
});

describe('alignSyllables', () => {
  const syllable = (text: string, x: number) => ({ text, x0: x, x1: x + 10 });

  it('keeps order and leaves melismatic notes without a syllable', () => {
    const pairs = alignSyllables(
      [syllable('a', 0), syllable('men', 95)],
      [5, 35, 65, 100],
    );

    expect(pairs.map(([slot, s]) => [slot, s.text])).toEqual([
      [0, 'a'],
      [3, 'men'],
    ]);
  });

  it('never gives two syllables the same note when there are enough notes', () => {
    // Both syllables are closest to the first note.
    const pairs = alignSyllables([syllable('a', 0), syllable('b', 4)], [6, 60]);

    expect(pairs.map(([slot]) => slot)).toEqual([0, 1]);
  });
});

describe('EZ lessons', () => {
  const converter = new EzPdfConverter();
  const sign = (key: string, x: number, y: number) =>
    ez('EZ Psaltica', key, x, y);
  const double = (x: number, y: number) => ez('EZ Oxeia', 'u', x, y);
  const text = (value: string, x: number, y: number, font = 'Serif') =>
    lyric(value, x).map((c) => ({ ...c, font, y }));
  const intro = [
    ...text('Study', 20, 28, 'Serif-Bold'),
    ...text('Sing slowly.', 20, 55),
  ];
  const pa = (x: number, y: number) => [sign('v', x, y), sign('V', x + 16, y)];
  const di = (x: number, y: number) => [
    sign('m', x, y),
    sign('<', x + 16, y),
    sign('C', x + 16, y),
  ];

  it('retains prose and joins wrapped exercises across pages, including internal pitch resets', () => {
    const { elements, unknownGlyphs } = converter.convert([
      page([
        ...intro,
        ...text('7', 20, 110),
        ...pa(40, 110),
        sign('1', 57, 110),
        sign('J', 91, 110),
        sign('0', 96, 110),
      ]),
      page([
        ...di(35, 60),
        sign('0', 52, 60),
        ...di(86, 60),
        double(104, 60),
        ...text('8', 20, 115),
        ...di(40, 115),
        sign('0', 57, 115),
        ...di(91, 115),
        ...text('Next part', 20, 145),
      ]),
    ]);
    expect(unknownGlyphs).toEqual([]);
    expect(elements[0]).toMatchObject({
      content: 'Study',
      paragraphStyleId: styles.Title,
    });
    expect(elements[1]).toMatchObject({
      content: 'Sing slowly.',
      paragraphStyleId: styles.DefaultText,
    });
    expect(elements.at(-1)).toMatchObject({ content: 'Next part' });
    const units = getPracticeUnits(elements);
    expect(units.map((u) => u.title)).toEqual(['7', '8']);
    const [a, b] = units;
    expect(elements[a.start + 1]).toMatchObject({
      scaleNote: ScaleNote.Pa,
      rhythmOnly: false,
    });
    expect(elements[b.start + 1]).toMatchObject({
      scaleNote: ScaleNote.Thi,
      rhythmOnly: false,
    });
    expect(elements[a.end]).toMatchObject({
      note: Note.Thi,
      measureBarRight: MeasureBar.MeasureBarDouble,
    });
    expect(notes(elements)[0].measureBarRight).toBe(MeasureBar.MeasureBarRight);
    expect(notes(elements).map((n) => n.lyrics)).toEqual(['', '', '', '']);
    const atoms = AnalysisService.analyze(elements, false).filter(
      (n): n is NoteAtomNode => n.nodeType === NodeType.NoteAtomNode,
    );
    expect(atoms.map((n) => n.physicalNote)).toEqual([
      ScaleNote.Vou,
      ScaleNote.Vou,
      ScaleNote.Thi,
      ScaleNote.Thi,
    ]);
    (globalThis as { APP_VERSION?: string }).APP_VERSION = 'test';
    const score = new Score();
    score.staff.elements.unshift(...elements);
    const reopened = SaveService.LoadScoreFromJson(
      SaveService.SaveScoreToJson(score),
    );
    expect(getPracticeUnits(reopened.staff.elements)).toEqual(units);
  });

  it('separates equivalents and applies the trigorgon to the first sound of a compound yporroi', () => {
    const { elements } = converter.convert([
      page([
        ...intro,
        sign('0', 30, 110),
        ez('EZ Special-I', 'T', 64, 110),
        sign('!', 100, 110),
        ...text('=', 119, 110),
        sign('0', 135, 110),
        double(180, 110),
        sign('1', 210, 110),
      ]),
    ]);
    const units = getPracticeUnits(elements);
    expect(units).toHaveLength(3);
    expect(units[1].title).toContain('=');
    // Examples with no starting martyria are rhythm exercises.
    expect(
      units.map((u) => (elements[u.start + 1] as ModeKeyElement).rhythmOnly),
    ).toEqual([true, true, true]);
    expect(elements[units[1].end]).toMatchObject({
      measureBarRight: MeasureBar.MeasureBarDouble,
    });
    const atoms = AnalysisService.analyze(elements, false).filter(
      (n): n is NoteAtomNode => n.nodeType === NodeType.NoteAtomNode,
    );
    expect(atoms.map((n) => n.duration)).toEqual([
      0.25, 0.25, 0.25, 0.25, 1, 1, 1,
    ]);
  });

  it('plays each printed interval sign from the same Pa, including leaps past an octave', () => {
    const special = (key: string, x: number, y: number) =>
      ez('EZ Special-I', key, x, y);
    // Rows 11-13 of the source print signs that do not match their labels.
    // The importer keeps and plays the printed signs, not the labels.
    const { elements, unknownGlyphs } = converter.convert([
      page([
        ...intro,
        ...text('Intervalos de 7\u00b0', 20, 100),
        sign('6', 140, 100),
        sign('y', 180, 100),
        sign('^', 230, 100),
        ...text('Intervalos de 8\u00b0', 20, 160),
        sign('7', 140, 160),
        sign('u', 180, 160),
        sign('&', 230, 160),
        ...text('Intervalos de 9\u00b0', 20, 220),
        sign('8', 140, 220),
        sign('i', 180, 220),
        sign('*', 230, 220),
        ...text('Intervalos de 10\u00b0', 20, 280),
        sign('9', 140, 280),
        special('(', 180, 280),
        sign('(', 230, 280),
        ...text('Intervalos de 11\u00b0', 20, 340),
        special('0', 140, 340),
        special('p', 180, 340),
        special(')', 230, 340),
        ...text('Intervalos de 12\u00b0', 20, 400),
        special('2', 140, 400),
        special('w', 180, 400),
        special('@', 230, 400),
        ...text('Intervalos de 13\u00b0', 20, 460),
        special('3', 140, 460),
        special('(', 180, 460),
        ...text('Intervalos de 14\u00b0', 20, 520),
        ...text('Intervalos de 15\u00b0', 20, 580),
      ]),
    ]);
    expect(unknownGlyphs).toEqual([]);
    const units = getPracticeUnits(elements);
    expect(units).toHaveLength(20);
    elements.forEach((element, index) => {
      element.index = index;
    });
    const playback = new PlaybackService();
    const options = createPlaybackOptions();
    const base = 440 * 2 ** (-10 / 72);
    // Signed moria from Pa in the standard diatonic scale.
    const up = [10, 8, 12, 12, 10, 8, 12];
    const down = [12, 8, 10, 12, 12, 8, 10];
    const moriaFromPa = (steps: number) => {
      let total = 0;
      for (let i = 0; i < Math.abs(steps); i++) {
        total += (steps > 0 ? up : down)[i % 7];
      }
      return Math.sign(steps) * total;
    };
    const printed = notes(elements).map((n) =>
      getNeumeValue(n.quantitativeNeume)!,
    );
    // The 7th to 10th rows print exactly their labeled interval.
    expect(printed.slice(0, 12)).toEqual(
      [6, 7, 8, 9].flatMap((n) => [n, n, -n]),
    );
    const moria = printed.map(moriaFromPa);
    expect(Math.max(...moria)).toBeGreaterThan(72);
    const events = playback.computePlaybackSequence(elements, options, false);
    expect(events).toHaveLength(units.length);
    units.forEach((unit, i) => {
      expect(elements[unit.start + 1]).toMatchObject({
        scaleNote: ScaleNote.Pa,
      });
      const selected = playback.computePlaybackSequence(
        elements,
        options,
        false,
        unit,
      );
      expect(selected).toHaveLength(1);
      expect(selected[0].frequency).toBeCloseTo(base * 2 ** (moria[i] / 72), 8);
      expect(events[i].frequency).toBe(selected[0].frequency);
    });
  });

  it('keeps each interval sign playable and preserves rows without music', () => {
    const { elements } = converter.convert([
      page([
        ...intro,
        ...text('Step 6', 20, 110),
        sign('6', 120, 110),
        sign('y', 158, 110),
        sign('^', 204, 110),
        ...text('Step 12', 20, 170),
        ez('EZ Special-I', '2', 120, 170),
        ez('EZ Special-I', '@', 204, 170),
        ...text('Step 14', 20, 220),
      ]),
    ]);
    const units = getPracticeUnits(elements);
    expect(units).toHaveLength(5);
    expect(units[2].title).toContain('Step 6');
    // An ordinary label is not an ordinal. Keep the printed triple signs.
    expect(
      notes(elements).map((note) => getNeumeValue(note.quantitativeNeume)),
    ).toEqual([6, 6, -6, 12, -12]);
    expect(elements.at(-1)).toMatchObject({ content: 'Step 14' });
    expect(
      AnalysisService.analyze(elements, false)
        .filter((n): n is NoteAtomNode => n.nodeType === NodeType.NoteAtomNode)
        .every((n) => n.physicalNote != null),
    ).toBe(true);
  });

  it('preserves the octave of large leaps in MusicXML', () => {
    const score = new Score();
    const { elements } = converter.convert([
      page([
        ...intro,
        ...text('Step 12', 20, 110),
        ez('EZ Special-I', '2', 120, 110),
        ...text('Step 12', 20, 170),
        ez('EZ Special-I', '@', 120, 170),
      ]),
    ]);
    score.staff.elements = elements;
    elements.forEach((element, index) => {
      element.index = index;
    });
    const xml = new MusicXmlExporter().export(
      score,
      new MusicXmlExporterOptions(),
    );
    expect(xml.match(/<octave>\d+<\/octave>/g)).toEqual([
      '<octave>5</octave>',
      '<octave>2</octave>',
    ]);
  });

  it('keeps the extra beat before a reduced rest and reads stacked fractions in order', () => {
    const { elements } = converter.convert([
      page([
        ...intro,
        sign('|', 20, 100),
        ez('EZ Special-I', 'j', 34, 100),
        sign('0', 39, 100),
        sign('x', 73, 100),
        sign('0', 74, 100),
        double(115, 100),
        sign('1', 135, 100),
        ...text('1', 30, 127, 'CambriaMath'),
        ...text('\u2044', 36, 131, 'CambriaMath'),
        ...text('2', 42, 136, 'CambriaMath'),
        ...text('1', 135, 131),
      ]),
    ]);
    expect(elements.at(-1)).toMatchObject({ content: '1' });
    expect(elements[getPracticeUnits(elements)[0].end + 1]).toMatchObject({
      content: '1\u20442',
    });
    expect(
      AnalysisService.analyze(elements, false).flatMap((n) =>
        'duration' in n ? [n.duration] : [],
      ),
    ).toEqual([1, 0.5, 0.5, 1, 1]);
  });

  it('keeps a chant with headings, lyrics and double bars on the chant path', () => {
    const { elements } = converter.convert([
      page([
        ...intro,
        sign('0', 32, BASELINE),
        double(80, BASELINE),
        sign('1', 100, BASELINE),
        double(140, BASELINE),
        ...lyric('La', 39),
      ]),
    ]);
    expect(elements.some((e) => e instanceof TextBoxElement)).toBe(false);
    expect(notes(elements)[0].lyrics).toBe('La');
  });

  it('keeps a chant with a Goudy Initialen drop cap, lyrics and double bars on the chant path', () => {
    const { elements } = converter.convert([
      page([
        ...intro,
        {
          font: 'Goudy Initialen',
          text: 'L',
          x: 16,
          y: LYRIC_BASELINE - 2,
          size: 36,
          width: 34,
        },
        sign('0', 60, BASELINE),
        double(100, BASELINE),
        sign('1', 120, BASELINE),
        double(160, BASELINE),
        ...lyric('ord', 64),
      ]),
    ]);

    expect(elements.some((e) => e instanceof TextBoxElement)).toBe(false);
    expect(elements[0]).toBeInstanceOf(DropCapElement);
    expect((elements[0] as DropCapElement).content).toBe('L');
    expect(notes(elements)[0].lyrics).toBe('ord');
  });

  it('preserves a Goudy Initialen drop cap in a lesson without turning it into a label', () => {
    const { elements } = converter.convert([
      page([
        ...intro,
        ...text('1', 20, 110),
        {
          font: 'GoudyInitialen',
          text: 'a',
          x: 35,
          y: 110,
          size: 32,
          width: 28,
        },
        sign('0', 72, 110),
        sign('1', 106, 110),
        double(140, 110),
      ]),
    ]);

    const units = getPracticeUnits(elements);
    expect(units).toHaveLength(1);
    expect(units[0].title).toBe('1');
    const dropCaps = elements.filter(
      (e): e is DropCapElement => e instanceof DropCapElement,
    );
    expect(dropCaps).toHaveLength(1);
    expect(dropCaps[0].content).toBe('A');
  });
});

describe('Goudy Initialen font recognition helpers', () => {
  it.each([
    'Goudy Initialen',
    'GoudyInitialen',
    'GoudyInitialen-Regular',
    'GoudyInitialen,Bold',
    'GoudyInitialenBT',
    'Goudy Initialen BT',
    'ABCDEF+GoudyInitialenBT',
    'ABCDEE+GoudyInitialen',
    'GoudyInitialenStd',
    'GoudyInitialenLT-Regular',
    'GoudyInitialenPro',
    'GoudyInitials',
    'Goudy Initials',
    'PFGoudyInitials',
    'PF Goudy Initials',
    'XYZABC+PFGoudyInitials-Regular',
    'LTCGoudyInitials',
    'GoudyInit',
    'ABCDEF+GoudyInitBT',
  ])('recognizes %s as Goudy Initialen drop-cap font', (fontName) => {
    expect(isGoudyInitialenFont(fontName)).toBe(true);
    expect(isDropCapFont(fontName)).toBe(true);
  });

  it.each([
    '',
    'Goudy Old Style',
    'GoudyOldStyle-Bold',
    'Goudy Bookletter 1911',
    'Goudy Stout',
    'Goudy Sans',
    'Sorts Mill Goudy',
    'Source Serif',
    'GFS Didot',
    'Athonite',
    'EZ Psaltica',
    'EZOmega',
    'Neanes',
  ])('does not recognize %s as Goudy Initialen', (fontName) => {
    expect(isGoudyInitialenFont(fontName)).toBe(false);
    expect(isDropCapFont(fontName)).toBe(false);
  });

  it('normalizes drop cap content cleanly across scripts and encodings', () => {
    expect(normalizeDropCapContent(' O ', 'Goudy Initialen')).toBe('O');
    expect(normalizeDropCapContent('a', 'GoudyInitialenBT')).toBe('A');
    expect(normalizeDropCapContent('Ο', 'PFGoudyInitials')).toBe('Ο');
    expect(normalizeDropCapContent('\uF041', 'GoudyInitialen')).toBe('A');
    expect(normalizeDropCapContent('\uF067', 'GoudyInitialen')).toBe('G');
    expect(normalizeDropCapContent('θ', 'SourceSerif4-Regular')).toBe('θ');
    expect(normalizeDropCapContent('   ', 'Goudy Initialen')).toBe('');
  });
});
