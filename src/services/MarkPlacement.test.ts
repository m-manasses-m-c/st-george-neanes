import { describe, expect, it } from 'vitest';

import { MartyriaElement, NoteElement } from '@/models/Element';
import { kentemataNeumes } from '@/models/NeumeReplacements';
import {
  Fthora,
  GorgonNeume,
  MeasureBar,
  QuantitativeNeume,
  TempoSign,
  Tie,
  TimeNeume,
  VocalExpressionNeume,
} from '@/models/Neumes';

import { fontService } from './FontService';
import { getMarkAdjustments, martyriaOverlays } from './MarkPlacement';
import { NeumeMappingService } from './NeumeMappingService';

describe.each([
  'Neanes',
  'NeanesLegacy',
  'NeanesRTL',
  'NeanesRTLLegacy',
  'NeanesStathisSeries',
  'NeanesStathisSeriesLegacy',
])('mark placement in %s', (font) => {
  it('clears the lower tie under an oligon with kentimata', () => {
    const note = new NoteElement();
    note.quantitativeNeume = QuantitativeNeume.OligonPlusKentemata;
    note.gorgonNeume = GorgonNeume.Gorgon_Top;
    const mark = VocalExpressionNeume.HeteronConnecting;
    note.vocalExpressionNeume = mark;
    expect(getMarkAdjustments(note, font).has(mark)).toBe(false);
    note.tie = Tie.YfenBelow;
    const shifts = getMarkAdjustments(note, font);
    expect(shifts.get(mark)?.y).toBeGreaterThan(0);
    expect(shifts.has(Tie.YfenBelow)).toBe(false);
  });
  it('clears a nearby double apostrophos without shifting a distant connector', () => {
    const note = new NoteElement();
    note.quantitativeNeume = QuantitativeNeume.OligonPlusKentemata;
    const mark = VocalExpressionNeume.HeteronConnecting;
    note.vocalExpressionNeume = mark;
    note.computedDoubleApostrophosDistance = 1.6;
    expect(getMarkAdjustments(note, font).get(mark)?.y).toBeGreaterThan(0);
    note.computedDoubleApostrophosDistance = 3;
    expect(getMarkAdjustments(note, font).has(mark)).toBe(false);
  });
  it('leaves a lone, anchored klasma untouched', () => {
    const note = new NoteElement();
    note.quantitativeNeume = QuantitativeNeume.Oligon;
    note.timeNeume = TimeNeume.Klasma_Top;
    expect(getMarkAdjustments(note, font).size).toBe(0);
  });
  it('centers the klasma on kentimata without changing the saved offsets', () => {
    for (const base of kentemataNeumes) {
      const note = new NoteElement();
      note.quantitativeNeume = base as QuantitativeNeume;
      const glyph = NeumeMappingService.getMapping(base).glyphName;
      const anchor =
        fontService.getMetadata(font).glyphsWithAnchors[glyph].gorgonTop;
      for (const sign of [TimeNeume.Klasma_Top, TimeNeume.Klasma_Bottom]) {
        note.timeNeume = sign;
        const position = getMarkAdjustments(note, font).get(sign)!;
        expect(position?.detached, base).toBe(true);
        const bbox = fontService.getGlyphBBox(
          font,
          NeumeMappingService.getMapping(sign).glyphName,
        );
        expect(position.x + (bbox.bBoxNE[0] + bbox.bBoxSW[0]) / 2).toBeCloseTo(
          anchor[0],
        );
        if (sign === TimeNeume.Klasma_Top) {
          expect(position.y - bbox.bBoxSW[1]).toBeCloseTo(-anchor[1]);
        } else {
          expect(position.y - bbox.bBoxNE[1]).toBeGreaterThan(
            -fontService.getGlyphBBox(font, glyph).bBoxSW[1],
          );
        }
      }
      expect(note.timeNeumeOffsetX).toBeNull();
      expect(note.timeNeumeOffsetY).toBeNull();
    }
  });
  it('keeps a klasma clear of a digorgon on the same side', () => {
    const note = new NoteElement();
    note.quantitativeNeume = QuantitativeNeume.Oligon;
    note.timeNeume = TimeNeume.Klasma_Top;
    note.gorgonNeume = GorgonNeume.Digorgon;
    const adjustment = getMarkAdjustments(note, font).get(note.timeNeume!)!;
    const bottom =
      fontService.getMarkOffset(font, 'oligon', 'klasmaAbove').y -
      fontService.getGlyphBBox(font, 'klasmaAbove').bBoxSW[1] +
      adjustment.y;
    const top =
      fontService.getMarkOffset(font, 'oligon', 'digorgon').y -
      fontService.getGlyphBBox(font, 'digorgon').bBoxNE[1];
    expect(bottom).toBeLessThan(top);
  });
  it('clears a fthora when the primary gorgon shares its anchor area', () => {
    const note = new NoteElement();
    note.quantitativeNeume = QuantitativeNeume.Oligon;
    note.gorgonNeume = GorgonNeume.Gorgon_Top;
    note.fthora = Fthora.DiatonicPa_Top;
    expect(
      getMarkAdjustments(note, font).get(GorgonNeume.Gorgon_Top)?.y,
    ).toBeLessThan(0);
  });
  it('moves a psifiston below an apli', () => {
    const note = new NoteElement();
    note.quantitativeNeume = QuantitativeNeume.Oligon;
    note.timeNeume = TimeNeume.Hapli;
    note.vocalExpressionNeume = VocalExpressionNeume.Psifiston;
    const position = getMarkAdjustments(note, font).get(
      VocalExpressionNeume.Psifiston,
    );
    expect(position?.y).toBeGreaterThan(0);
  });
  it('stacks an above-bar tempo sign on a martyria with a fthora', () => {
    const m = new MartyriaElement();
    m.tempo = TempoSign.QuickAbove;
    m.fthora = Fthora.DiatonicPa_Top;
    const single = martyriaOverlays(m, font).get(m.tempo)!;
    expect(single.shift).toBe(0);
    m.measureBarLeft = MeasureBar.MeasureBarTopAbove;
    const positions = martyriaOverlays(m, font);
    const tempo = positions.get(m.tempo)!;
    const bar = positions.get(m.measureBarLeft!)!;
    expect(
      tempo.y - fontService.getGlyphBBox(font, 'agogiGorgiAbove').bBoxSW[1],
    ).toBeLessThan(
      bar.y -
        fontService.getGlyphBBox(font, 'barlineShortSingleAbove').bBoxNE[1],
    );
  });
});
