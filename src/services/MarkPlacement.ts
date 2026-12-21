import type { MartyriaElement, NoteElement } from '@/models/Element';
import { isMeasureBarAboveVariant } from '@/models/NeumeReplacements';
import {
  GorgonNeume,
  type Neume,
  TimeNeume,
  VocalExpressionNeume,
} from '@/models/Neumes';

import { fontService } from './FontService';
import {
  NeumeMappingService,
  type SbmuflGlyphName,
} from './NeumeMappingService';

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Adjustment {
  // In em, positive y down. Detached marks have no OpenType anchor and
  // are positioned directly from the base origin instead.
  x: number;
  y: number;
  detached: boolean;
}

const gap = 0.045;

function bounds(
  font: string,
  glyph: SbmuflGlyphName,
  x: number,
  y: number,
): Box {
  const { bBoxSW, bBoxNE } = fontService.getGlyphBBox(font, glyph);
  return {
    left: x + bBoxSW[0],
    right: x + bBoxNE[0],
    top: y - bBoxNE[1],
    bottom: y - bBoxSW[1],
  };
}

// Only move outward when ink overlaps. Each subsequent mark must also
// clear the earlier ones, including marks shifted by a previous collision.
function separate(box: Box, occupied: Box[], above: boolean) {
  let shift = 0;
  for (let pass = 0; pass < occupied.length; pass++) {
    const before = shift;
    for (const other of occupied) {
      if (
        box.right <= other.left ||
        box.left >= other.right ||
        box.bottom + shift <= other.top ||
        box.top + shift >= other.bottom
      ) {
        continue;
      }
      shift = above
        ? other.top - gap - box.bottom
        : other.bottom + gap - box.top;
    }
    if (before === shift) {
      break;
    }
  }
  return shift;
}

export function getMarkAdjustments(note: NoteElement, font: string) {
  const result = new Map<Neume, Adjustment>();
  if (
    !note.timeNeume &&
    !note.vocalExpressionNeume &&
    !note.koronis &&
    !note.gorgonNeume &&
    !note.secondaryGorgonNeume
  ) {
    return result;
  }

  const marks = [
    note.stavros ? VocalExpressionNeume.Cross_Top : null,
    note.vocalExpressionNeume,
    note.timeNeume,
    note.koronis ? TimeNeume.Koronis : null,
    note.gorgonNeume,
    note.secondaryGorgonNeume,
    note.fthora,
    note.secondaryFthora,
    note.tertiaryFthora,
    note.accidental,
    note.secondaryAccidental,
    note.tertiaryAccidental,
    note.tie,
  ].filter((m) => m != null);
  if (
    marks.length === 1 &&
    !note.timeNeume &&
    note.computedDoubleApostrophosDistance == null
  ) {
    return result;
  }
  const [base, ...glyphs] = fontService.resolveContextualSubstitutions(
    font,
    [note.quantitativeNeume, ...marks].map(
      (m) => NeumeMappingService.getMapping(m).glyphName,
    ),
  );
  const anchors = fontService.getMetadata(font).glyphsWithAnchors;
  const baseAnchors = anchors[base];
  if (!baseAnchors) {
    return result;
  }
  const occupied: Box[] = [];
  const place = (mark: Neume, above?: boolean) => {
    const index = marks.findIndex((m) => m === mark);
    const glyph = glyphs[index];
    const markAnchors = anchors[glyph];
    if (!markAnchors) {
      return;
    }
    const key = Object.keys(markAnchors).find((k) => baseAnchors[k]);
    let x: number;
    let y: number;
    if (key) {
      x = baseAnchors[key][0] - markAnchors[key][0];
      y = markAnchors[key][1] - baseAnchors[key][1];
    } else if (
      (mark === TimeNeume.Klasma_Top || mark === TimeNeume.Klasma_Bottom) &&
      baseAnchors.gorgonTop
    ) {
      // Kentimata have a gorgon anchor but no klasma anchors. Center
      // the klasma on the same component and clear the lower stroke.
      const box = fontService.getGlyphBBox(font, glyph);
      x = baseAnchors.gorgonTop[0] - (box.bBoxNE[0] + box.bBoxSW[0]) / 2;
      y = above
        ? box.bBoxSW[1] - baseAnchors.gorgonTop[1]
        : box.bBoxNE[1] - fontService.getGlyphBBox(font, base).bBoxSW[1] + gap;
    } else {
      return;
    }

    const box = bounds(font, glyph, x, y);
    const shift = above == null ? 0 : separate(box, occupied, above);
    if (!key || shift) {
      result.set(mark, {
        x: key ? 0 : x,
        y: (key ? 0 : y) + shift,
        detached: !key,
      });
    }
    occupied.push({ ...box, top: box.top + shift, bottom: box.bottom + shift });
  };

  for (const mark of marks) {
    if (
      mark !== note.gorgonNeume &&
      mark !== note.secondaryGorgonNeume &&
      mark !== note.timeNeume &&
      mark !== note.vocalExpressionNeume &&
      mark !== TimeNeume.Koronis
    ) {
      place(mark);
    }
  }
  if (note.gorgonNeume) {
    place(note.gorgonNeume, note.gorgonNeume !== GorgonNeume.Gorgon_Bottom);
  }
  if (note.secondaryGorgonNeume) {
    place(note.secondaryGorgonNeume, true);
  }
  if (note.timeNeume) {
    place(note.timeNeume, note.timeNeume === TimeNeume.Klasma_Top);
  }
  if (note.vocalExpressionNeume) {
    const distance = note.computedDoubleApostrophosDistance;
    if (distance != null) {
      const nextX = font.includes('RTL') ? -distance : distance;
      occupied.push(bounds(font, 'apostrofosSyndesmos', nextX, 0));
    }
    place(note.vocalExpressionNeume, false);
  }
  if (note.koronis) {
    place(TimeNeume.Koronis, true);
  }
  return result;
}

// A tempo mark and an above-staff bar both attach to the martyria (or
// to its fthora). Compute both from that origin for adjacent-note spacing.
export function martyriaOverlays(martyria: MartyriaElement, font: string) {
  const overlays = new Map<Neume, { x: number; y: number; shift: number }>();
  const bar = martyria.measureBarLeft;
  if (martyria.error || (!martyria.tempo && !isMeasureBarAboveVariant(bar))) {
    return overlays;
  }
  const base = NeumeMappingService.getMapping(martyria.note).glyphName;
  const fthora = martyria.fthora
    ? NeumeMappingService.getMapping(martyria.fthora).glyphName
    : null;
  const anchors = fontService.getMetadata(font).glyphsWithAnchors;
  const occupied: Box[] = [];
  const add = (mark: Neume) => {
    const glyph = NeumeMappingService.getMapping(mark).glyphName;
    const onFthora =
      fthora &&
      Object.keys(anchors[glyph] ?? {}).some((key) => anchors[fthora]?.[key]);
    const origin =
      onFthora && fthora
        ? fontService.getMarkOffset(font, base, fthora)
        : { x: 0, y: 0 };
    const anchor = fontService.getMarkOffset(
      font,
      onFthora && fthora ? fthora : base,
      glyph,
    );
    const x = origin.x + anchor.x;
    const y = origin.y + anchor.y;
    const box = bounds(font, glyph, x, y);
    const shift = separate(box, occupied, true);
    overlays.set(mark, { x, y: y + shift, shift });
    occupied.push({ ...box, top: box.top + shift, bottom: box.bottom + shift });
  };
  if (bar && isMeasureBarAboveVariant(bar)) {
    add(bar);
  }
  if (martyria.tempo) {
    add(martyria.tempo);
  }
  return overlays;
}
