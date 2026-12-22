import { Mp3Encoder } from 'virtual:lamejs';

import metadataLegacy from '@/assets/fonts/neanes.metadata.json';
import metadataEngraving from '@/assets/fonts/neanesengraving.metadata.json';
import glyphnames from '@/assets/fonts/sbmufl/glyphnames.json';
import {
  type DropCapElement,
  ElementType,
  type FootnoteAnchorElement,
  type ImageBoxElement,
  type MartyriaElement,
  type ModeKeyElement,
  type NoteElement,
  type RichTextBoxElement,
  type ScoreElement,
  type TempoElement,
  TextBoxAlignment,
  type TextBoxElement,
} from '@/models/Element';
import {
  ModeSign,
  type Neume,
  QuantitativeNeume,
  TimeNeume,
  VocalExpressionNeume,
} from '@/models/Neumes';
import type { Page } from '@/models/Page';
import type { PageSetup } from '@/models/PageSetup';
import {
  BUILT_IN_PARAGRAPH_STYLE_IDS,
  getTextBoxParagraphStyleFallbackId,
  resolveParagraphStyle,
} from '@/models/ParagraphStyle';
import type { Score } from '@/models/Score';
import { fontService } from '@/services/FontService';
import {
  footnoteBodyMarkerText,
  footnoteMarkerStyle,
  footnoteMarkerText,
} from '@/services/FootnoteLayout';
import { getMarkAdjustments, martyriaOverlays } from '@/services/MarkPlacement';
import {
  NeumeMappingService,
  type SbmuflGlyphName,
} from '@/services/NeumeMappingService';
import {
  createImagePdf,
  type PdfPageImage,
} from '@/services/rendering/pdfDocument';
import { TATWEEL } from '@/utils/constants';
import { resolveFontCss, resolveFontStyle } from '@/utils/fontStyle';
import { parseFontVariantCaps } from '@/utils/fontVariants';
import {
  getFontFamilyWithFallback,
  getLegacyNeumeFontFamily,
} from '@/utils/getFontFamilyWithFallback';
import { resolvePageMargins } from '@/utils/PageMargins';
import { getDisplayedPageNumber } from '@/utils/PageNumbering';
import { replaceTokens, type TokenMetadata } from '@/utils/replaceTokens';
import { richTextParagraphStyleIdFromClassName } from '@/utils/richTextParagraphStyleClasses';
import {
  resolveRunningMarkerPageMetadata,
  type RunningMarkerPageMetadata,
} from '@/utils/runningMarkers';

import { renderSamples } from './Mp3Export';
import {
  buildAudioSpecificConfig,
  Mp4Muxer,
  type Mp4VideoCodec,
  type ParsedMp3Frame,
  parseMp3Frames,
  parseVp9CodecString,
} from './Mp4Muxer';
import type { PlaybackSequenceEvent } from './PlaybackService';

const SAMPLE_RATE = 44100;
const AUDIO_BITRATE_KBPS = 128;
const AUDIO_BITRATE_BPS = AUDIO_BITRATE_KBPS * 1000;
const AAC_SAMPLES_PER_FRAME = 1024;
const VIDEO_TIMESCALE = 90000;
const VIDEO_BITRATE_BPS = 2_500_000;
const AUDIO_RELEASE_SECONDS = 0.12;
const DEFAULT_MAX_FRAME_DURATION_SECONDS = 0.5;
const DEFAULT_KEYFRAME_INTERVAL_SECONDS = 2.0;
const DEFAULT_MAX_VIDEO_MACROBLOCKS = 3600;
const DEFAULT_MAX_VIDEO_EDGE = 1280;
const PDF_PIXELS_PER_INCH = 220;
const YIELD_INTERVAL_MS = 30;

// Highlight colors matching ScorePageContent.vue (.neume-box .audio-selected).
const HIGHLIGHT_FILL = 'rgba(152, 251, 152, 0.55)';
const HIGHLIGHT_STROKE = 'rgba(34, 197, 94, 0.55)';

export type Mp4AudioMix = Parameters<typeof renderSamples>[1];

export interface Mp4ExportProgress {
  phase: 'audio' | 'video' | 'muxing';
  progress: number;
}

export type Mp4ExportProgressCallback = (progress: Mp4ExportProgress) => void;

export interface VideoDimensions {
  width: number;
  height: number;
}

export interface VideoTimelineFrame {
  startTime: number;
  duration: number;
  pageIndex: number;
  elementIndex: number | null;
  isKeyframe: boolean;
}

export interface VideoTimelineOptions {
  totalDuration?: number;
  maxFrameDuration?: number;
  keyframeInterval?: number;
}

export interface HighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Map every SBMUFL glyph name and optional contextual-substitution glyph name
// to its Unicode text string so Canvas 2D can draw resolved neume runs.
const glyphNameToTextMap = new Map<string, string>();
for (const [name, entry] of Object.entries(
  glyphnames as Record<string, { codepoint: string }>,
)) {
  const cp = Number('0x' + entry.codepoint.substring(2));
  glyphNameToTextMap.set(name, String.fromCodePoint(cp));
}
for (const source of [
  metadataLegacy.optionalGlyphs,
  metadataEngraving.optionalGlyphs,
]) {
  for (const [name, entry] of Object.entries(
    source as Record<string, { codepoint: string }>,
  )) {
    const cp = Number('0x' + entry.codepoint.substring(2));
    glyphNameToTextMap.set(name, String.fromCodePoint(cp));
  }
}

function getTextForGlyph(glyphName: SbmuflGlyphName): string {
  return glyphNameToTextMap.get(glyphName) ?? '?';
}

// The page picks a stylistic variant with a font feature, which canvas text
// does not support, so the variant is drawn through its own code point.
export function getTextForNeume(neume: Neume): string {
  const mapping = NeumeMappingService.getMapping(neume);
  if (!mapping) {
    return '?';
  }
  const variant =
    mapping.salt != null
      ? glyphNameToTextMap.get(
          `${mapping.glyphName}.salt${String(mapping.salt).padStart(2, '0')}`,
        )
      : undefined;
  return variant ?? mapping.text;
}

// Compute crisp aspect-matched even HD video dimensions that stay within
// H.264 Level 3.1 (3600 macroblocks = 1280x720 pixel budget) and VP9 Level 3.1.
export function computeVideoDimensions(
  pageWidth: number,
  pageHeight: number,
  maxMacroblocks = DEFAULT_MAX_VIDEO_MACROBLOCKS,
  maxEdge = DEFAULT_MAX_VIDEO_EDGE,
): VideoDimensions {
  const safeW = pageWidth > 0 ? pageWidth : 816;
  const safeH = pageHeight > 0 ? pageHeight : 1056;

  // Target total pixel count matching the macroblock area budget (256 px/MB).
  const maxPixels = maxMacroblocks * 256;
  let scale = Math.min(
    maxEdge / Math.max(safeW, safeH),
    Math.sqrt(maxPixels / (safeW * safeH)),
  );

  const toEven = (value: number) => Math.max(2, Math.floor(value / 2) * 2);
  let width = toEven(safeW * scale);
  let height = toEven(safeH * scale);

  // Shrink slightly until macroblock count (16x16 blocks) fits within budget.
  while (
    Math.ceil(width / 16) * Math.ceil(height / 16) > maxMacroblocks &&
    width > 2 &&
    height > 2
  ) {
    scale *= 0.99;
    width = toEven(safeW * scale);
    height = toEven(safeH * scale);
  }

  return { width, height };
}

function buildElementPageIndexMap(
  pages: readonly Page[],
): Map<ScoreElement, number> {
  const map = new Map<ScoreElement, number>();
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    for (const line of pages[pageIndex].allLines) {
      for (const element of line.elements) {
        map.set(element, pageIndex);
      }
    }
  }
  return map;
}

// Plan a contiguous, event-aligned video frame timeline from PlaybackSequenceEvent[].
// Consecutive events belonging to the same score element (e.g. compound neumes)
// are merged, long holds are subdivided, and keyframes are forced at start,
// on every page turn, and periodically for smooth scrubbing.
export function buildVideoFrameTimeline(
  score: Score,
  pages: readonly Page[],
  events: readonly PlaybackSequenceEvent[],
  options?: VideoTimelineOptions,
): VideoTimelineFrame[] {
  if (pages.length === 0 || events.length === 0) {
    return [];
  }

  const maxFrameDuration = Math.max(
    0.05,
    options?.maxFrameDuration ?? DEFAULT_MAX_FRAME_DURATION_SECONDS,
  );
  const keyframeInterval = Math.max(
    maxFrameDuration,
    options?.keyframeInterval ?? DEFAULT_KEYFRAME_INTERVAL_SECONDS,
  );

  const elementPageMap = buildElementPageIndexMap(pages);
  const staffElements = score.staff.elements;
  const resolvePageIndex = (
    elementIndex: number | null,
    fallbackPage: number,
  ): number => {
    if (elementIndex == null) {
      return fallbackPage;
    }
    const element = staffElements[elementIndex];
    if (!element) {
      return fallbackPage;
    }
    const mapped = elementPageMap.get(element);
    if (mapped !== undefined) {
      return mapped;
    }
    if (element.page >= 1 && element.page <= pages.length) {
      return element.page - 1;
    }
    return fallbackPage;
  };

  interface RawSegment {
    startTime: number;
    endTime: number;
    pageIndex: number;
    elementIndex: number | null;
  }

  const rawSegments: RawSegment[] = [];
  const pushSegment = (
    startTime: number,
    endTime: number,
    pageIndex: number,
    elementIndex: number | null,
  ) => {
    if (endTime <= startTime + 1e-6) {
      return;
    }
    const prev = rawSegments.at(-1);
    if (
      prev &&
      prev.pageIndex === pageIndex &&
      prev.elementIndex === elementIndex &&
      Math.abs(prev.endTime - startTime) <= 1e-5
    ) {
      prev.endTime = endTime;
      return;
    }
    rawSegments.push({ startTime, endTime, pageIndex, elementIndex });
  };

  let currentPage = resolvePageIndex(events[0].elementIndex, 0);
  let cursorTime = 0;

  for (const event of events) {
    const start = Math.max(cursorTime, event.absoluteTime);
    const end = start + Math.max(0, event.duration);
    const element = staffElements[event.elementIndex];
    const activeIndex = element ? event.elementIndex : null;
    const eventPage = resolvePageIndex(activeIndex, currentPage);

    if (start > cursorTime + 1e-6) {
      pushSegment(cursorTime, start, currentPage, null);
    }
    if (end > start + 1e-6) {
      pushSegment(start, end, eventPage, activeIndex);
      currentPage = eventPage;
      cursorTime = end;
    }
  }

  const lastEvent = events[events.length - 1];
  const lastEventEnd = Math.max(
    cursorTime,
    lastEvent.absoluteTime + lastEvent.duration,
  );
  const targetTotalDuration = Math.max(
    lastEventEnd + AUDIO_RELEASE_SECONDS,
    options?.totalDuration ?? 0,
  );

  if (targetTotalDuration > cursorTime + 1e-6) {
    pushSegment(cursorTime, targetTotalDuration, currentPage, null);
  }

  const frames: VideoTimelineFrame[] = [];
  let lastPageIndex = -1;
  let lastKeyframeTime = -Infinity;

  for (const segment of rawSegments) {
    const segDuration = segment.endTime - segment.startTime;
    const subdivisions = Math.max(1, Math.ceil(segDuration / maxFrameDuration));
    const step = segDuration / subdivisions;

    for (let i = 0; i < subdivisions; i++) {
      const startTime = segment.startTime + i * step;
      const endTime =
        i === subdivisions - 1
          ? segment.endTime
          : segment.startTime + (i + 1) * step;
      const duration = endTime - startTime;
      if (duration <= 1e-6) {
        continue;
      }

      const isPageChange = segment.pageIndex !== lastPageIndex;
      const isKeyframe =
        frames.length === 0 ||
        isPageChange ||
        startTime - lastKeyframeTime >= keyframeInterval - 1e-6;

      frames.push({
        startTime,
        duration,
        pageIndex: segment.pageIndex,
        elementIndex: segment.elementIndex,
        isKeyframe,
      });

      if (isKeyframe) {
        lastKeyframeTime = startTime;
      }
      lastPageIndex = segment.pageIndex;
    }
  }

  return frames;
}

// Convert chunk timestamps (microseconds) to drift-free integer MP4 sample
// durations in track timescale ticks so total video duration matches audio.
export function computeSampleTicks(
  timestampsUs: readonly number[],
  totalDurationSec: number,
  timescale: number,
): number[] {
  if (timestampsUs.length === 0) {
    return [];
  }

  const totalTicks = Math.max(
    timestampsUs.length,
    Math.round(totalDurationSec * timescale),
  );
  const ticks: number[] = [];
  let accumulated = 0;

  for (let i = 0; i < timestampsUs.length; i++) {
    let targetEndTicks: number;
    if (i < timestampsUs.length - 1) {
      targetEndTicks = Math.round(
        (timestampsUs[i + 1] / 1_000_000) * timescale,
      );
      const remainingSamples = timestampsUs.length - 1 - i;
      targetEndTicks = Math.min(targetEndTicks, totalTicks - remainingSamples);
    } else {
      targetEndTicks = totalTicks;
    }

    const duration = Math.max(1, targetEndTicks - accumulated);
    ticks.push(duration);
    accumulated += duration;
  }

  return ticks;
}

// Compute the page-coordinate highlight rectangle for the active playing element.
export function computeHighlightRect(
  element: ScoreElement,
  pageSetup: PageSetup,
  metrics: { neumeFontHeight: number },
): HighlightRect | null {
  const rtl = pageSetup.melkiteRtl;
  const padX = Math.max(4, pageSetup.neumeDefaultFontSize * 0.18);
  const padY = Math.max(3, pageSetup.neumeDefaultFontSize * 0.14);

  if (element.elementType === ElementType.Note) {
    const note = element as NoteElement;
    const width =
      note.neumeWidth > 0
        ? note.neumeWidth
        : Math.max(note.width, pageSetup.neumeDefaultFontSize);
    const left = rtl ? pageSetup.pageWidth - note.x - width : note.x;
    return {
      x: left - padX,
      y: note.y - padY,
      width: width + padX * 2,
      height: metrics.neumeFontHeight + padY * 2,
    };
  }

  if (element.elementType === ElementType.Martyria) {
    const martyria = element as MartyriaElement;
    const width =
      martyria.neumeWidth > 0
        ? martyria.neumeWidth
        : Math.max(martyria.width, pageSetup.neumeDefaultFontSize);
    const left = rtl ? pageSetup.pageWidth - martyria.x - width : martyria.x;
    const verticalOffset =
      pageSetup.martyriaVerticalOffset + martyria.verticalOffset;
    return {
      x: left - padX,
      y: martyria.y + verticalOffset - padY,
      width: width + padX * 2,
      height: metrics.neumeFontHeight + padY * 2,
    };
  }

  if (element.elementType === ElementType.Tempo) {
    const tempo = element as TempoElement;
    const width =
      tempo.neumeWidth > 0
        ? tempo.neumeWidth
        : Math.max(tempo.width, pageSetup.neumeDefaultFontSize);
    const left = rtl ? pageSetup.pageWidth - tempo.x - width : tempo.x;
    return {
      x: left - padX,
      y: tempo.y - padY,
      width: width + padX * 2,
      height: metrics.neumeFontHeight + padY * 2,
    };
  }

  return null;
}

// Encode PCM Int16 blocks to individual MPEG Layer III frames using lamejs.
export async function encodeMp3AudioTrack(
  pcmBlocks: readonly Int16Array[],
  sampleRate = SAMPLE_RATE,
  bitrateKbps = AUDIO_BITRATE_KBPS,
): Promise<{ frames: ParsedMp3Frame[]; totalSamples: number }> {
  const encoder = new Mp3Encoder(1, sampleRate, bitrateKbps);
  const rawParts: Uint8Array[] = [];
  let totalSamples = 0;
  let nextYield = performance.now() + YIELD_INTERVAL_MS;

  for (const block of pcmBlocks) {
    totalSamples += block.length;
    const encoded = encoder.encodeBuffer(block);
    if (encoded.length > 0) {
      rawParts.push(new Uint8Array(encoded));
    }
    if (performance.now() >= nextYield) {
      await yieldToEventLoop();
      nextYield = performance.now() + YIELD_INTERVAL_MS;
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    rawParts.push(new Uint8Array(flushed));
  }

  let totalBytes = 0;
  for (const part of rawParts) {
    totalBytes += part.byteLength;
  }
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const part of rawParts) {
    combined.set(part, offset);
    offset += part.byteLength;
  }

  return {
    frames: parseMp3Frames(combined),
    totalSamples,
  };
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function toUint8ArrayCopy(
  raw: AllowSharedBufferSource,
): Uint8Array<ArrayBuffer> {
  const view = ArrayBuffer.isView(raw)
    ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
    : new Uint8Array(raw);
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy;
}

// ---------------------------------------------------------------------------
// Canvas 2D Score Page Renderer
// ---------------------------------------------------------------------------

interface PageRenderContext {
  score: Score;
  pages: readonly Page[];
  runningMarkers: RunningMarkerPageMetadata[];
  images: Map<string, HTMLImageElement>;
  neumeFontHeight: number;
  neumeBaselineOffset: number;
}

interface GlyphDrawSpec {
  glyphName: SbmuflGlyphName;
  color: string;
  strokeWidth: number;
  offsetX: number;
  offsetY: number;
  detached: boolean;
}

function measureFontVerticalMetrics(
  ctx: CanvasRenderingContext2D,
  fontCss: string,
  fallbackFontSize: number,
) {
  ctx.save();
  ctx.font = fontCss;
  const metrics = ctx.measureText('Mg');
  ctx.restore();
  const ascent =
    metrics.fontBoundingBoxAscent > 0
      ? metrics.fontBoundingBoxAscent
      : fallbackFontSize * 0.8;
  const descent =
    metrics.fontBoundingBoxDescent > 0
      ? metrics.fontBoundingBoxDescent
      : fallbackFontSize * 0.2;
  return { ascent, descent, height: ascent + descent };
}

function measureNeumeMetrics(
  ctx: CanvasRenderingContext2D,
  pageSetup: PageSetup,
) {
  const fontFamily = pageSetup.neumeDefaultFontFamily;
  const fontSize = pageSetup.neumeDefaultFontSize;
  const fontCss = `${fontSize}px "${fontFamily}"`;
  const fontMetrics = fontService.getMetrics(fontFamily);
  ctx.save();
  ctx.font = fontCss;
  const measured = ctx.measureText('');
  ctx.restore();
  const measuredHeight =
    measured.fontBoundingBoxAscent + measured.fontBoundingBoxDescent;
  const neumeFontHeight =
    measuredHeight > 0
      ? measuredHeight
      : fontSize * (fontMetrics.winAscent + fontMetrics.winDescent);
  const neumeFontAscent = fontMetrics.ascent * fontSize;
  const neumeBaselineOffset =
    neumeFontAscent + (neumeFontHeight - fontSize) / 2;
  return { neumeFontHeight, neumeBaselineOffset };
}

function drawGlyphText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  strokeWidth: number,
  strokeColor?: string,
) {
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  if (strokeWidth > 0) {
    ctx.strokeStyle =
      strokeColor && strokeColor !== 'currentcolor' ? strokeColor : color;
    ctx.lineWidth = strokeWidth;
    ctx.strokeText(text, x, y);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function measureGlyphAdvance(
  ctx: CanvasRenderingContext2D,
  fontFamily: string,
  fontSize: number,
  neume: Neume,
): number {
  const mapping = NeumeMappingService.getMapping(neume);
  const metaAdvance = mapping
    ? fontService.getAdvanceWidth(fontFamily, mapping.glyphName)
    : undefined;
  if (typeof metaAdvance === 'number' && metaAdvance > 0) {
    return metaAdvance * fontSize;
  }
  ctx.save();
  ctx.font = `${fontSize}px "${fontFamily}"`;
  const width = ctx.measureText(getTextForNeume(neume)).width;
  ctx.restore();
  return width;
}

function drawNoteElement(
  ctx: CanvasRenderingContext2D,
  note: NoteElement,
  pageSetup: PageSetup,
  renderCtx: PageRenderContext,
  overridePos?: { x: number; y: number; alternateLine?: boolean },
) {
  const fontFamily = pageSetup.neumeDefaultFontFamily;
  const alternateLine = overridePos?.alternateLine ?? false;
  const fontSize = alternateLine
    ? pageSetup.alternateLineDefaultFontSize
    : pageSetup.neumeDefaultFontSize;
  const rtl = pageSetup.melkiteRtl;
  const baseColor = alternateLine
    ? pageSetup.alternateLineDefaultColor
    : pageSetup.neumeDefaultColor;

  let baselineOffset = renderCtx.neumeBaselineOffset;
  if (alternateLine) {
    const fontMetrics = fontService.getMetrics(fontFamily);
    const measured = measureFontVerticalMetrics(
      ctx,
      `${fontSize}px "${fontFamily}"`,
      fontSize,
    );
    baselineOffset =
      fontMetrics.ascent * fontSize + (measured.height - fontSize) / 2;
  }

  const boxWidth = note.neumeWidth > 0 ? note.neumeWidth : note.width;
  const originX =
    overridePos != null
      ? overridePos.x
      : rtl
        ? pageSetup.pageWidth - note.x - boxWidth
        : note.x;
  const originY = overridePos != null ? overridePos.y : note.y;
  const baselineY = originY + baselineOffset;

  ctx.save();
  ctx.font = `${fontSize}px "${fontFamily}"`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  let cursorX = originX;

  const barLeft = note.measureBarLeft ?? note.computedMeasureBarLeft;
  const isBarLeftAbove = barLeft?.endsWith('Above') ?? false;
  if (barLeft && !isBarLeftAbove) {
    const barX =
      cursorX +
      note.computedMeasureBarLeftOffsetX +
      (note.measureBarLeftOffsetX ?? 0) * fontSize;
    const barY = baselineY + (note.measureBarLeftOffsetY ?? 0) * fontSize;
    drawGlyphText(
      ctx,
      getTextForNeume(barLeft),
      barX,
      barY,
      pageSetup.measureBarDefaultColor,
      pageSetup.measureBarDefaultStrokeWidth,
    );
    cursorX +=
      measureGlyphAdvance(ctx, fontFamily, fontSize, barLeft) +
      note.computedMeasureBarLeftLeadingSpacing;
  }

  if (note.vareia && !rtl) {
    drawGlyphText(
      ctx,
      getTextForNeume(VocalExpressionNeume.Vareia),
      cursorX + (note.vareiaOffsetX ?? 0) * fontSize,
      baselineY + (note.vareiaOffsetY ?? 0) * fontSize,
      baseColor,
      pageSetup.neumeDefaultStrokeWidth,
    );
    cursorX +=
      measureGlyphAdvance(
        ctx,
        fontFamily,
        fontSize,
        VocalExpressionNeume.Vareia,
      ) + note.vareiaInternalSpacing;
  }

  const bodyX = cursorX;
  const adjustments = getMarkAdjustments(note, fontFamily);
  const timeAdjustment = note.timeNeume
    ? adjustments.get(note.timeNeume)
    : undefined;

  const markSpecs: GlyphDrawSpec[] = [];
  const pushMark = (
    neume: Neume | null | undefined,
    color: string,
    strokeWidth: number,
    offsetX: number | null | undefined,
    offsetY: number | null | undefined,
    detached = false,
  ) => {
    if (neume == null) {
      return;
    }
    const mapping = NeumeMappingService.getMapping(neume);
    if (!mapping) {
      return;
    }
    markSpecs.push({
      glyphName: mapping.glyphName,
      color,
      strokeWidth,
      offsetX: offsetX ?? 0,
      offsetY: offsetY ?? 0,
      detached,
    });
  };

  if (note.stavros) {
    pushMark(
      VocalExpressionNeume.Cross_Top,
      pageSetup.crossDefaultColor,
      pageSetup.crossDefaultStrokeWidth,
      note.stavrosOffsetX,
      note.stavrosOffsetY,
    );
  }
  if (note.vocalExpressionNeume) {
    const isHeteron =
      note.vocalExpressionNeume === VocalExpressionNeume.Heteron ||
      note.vocalExpressionNeume === VocalExpressionNeume.HeteronConnecting ||
      note.vocalExpressionNeume ===
        VocalExpressionNeume.HeteronConnectingLong ||
      note.vocalExpressionNeume === VocalExpressionNeume.Endofonon;
    pushMark(
      note.vocalExpressionNeume,
      isHeteron ? pageSetup.heteronDefaultColor : baseColor,
      isHeteron
        ? pageSetup.heteronDefaultStrokeWidth
        : pageSetup.neumeDefaultStrokeWidth,
      note.vocalExpressionNeumeOffsetX,
      (note.vocalExpressionNeumeOffsetY ?? 0) +
        (adjustments.get(note.vocalExpressionNeume)?.y ?? 0),
    );
  }
  if (note.timeNeume) {
    pushMark(
      note.timeNeume,
      baseColor,
      pageSetup.neumeDefaultStrokeWidth,
      (note.timeNeumeOffsetX ?? 0) + (timeAdjustment?.x ?? 0),
      (note.timeNeumeOffsetY ?? 0) + (timeAdjustment?.y ?? 0),
      timeAdjustment?.detached ?? false,
    );
  }
  if (note.koronis) {
    pushMark(
      TimeNeume.Koronis,
      pageSetup.koronisDefaultColor,
      pageSetup.koronisDefaultStrokeWidth,
      note.koronisOffsetX,
      (note.koronisOffsetY ?? 0) + (adjustments.get(TimeNeume.Koronis)?.y ?? 0),
    );
  }
  if (note.gorgonNeume) {
    pushMark(
      note.gorgonNeume,
      pageSetup.gorgonDefaultColor,
      pageSetup.gorgonDefaultStrokeWidth,
      note.gorgonNeumeOffsetX,
      (note.gorgonNeumeOffsetY ?? 0) +
        (adjustments.get(note.gorgonNeume)?.y ?? 0),
    );
  }
  if (note.secondaryGorgonNeume) {
    pushMark(
      note.secondaryGorgonNeume,
      pageSetup.gorgonDefaultColor,
      pageSetup.gorgonDefaultStrokeWidth,
      note.secondaryGorgonNeumeOffsetX,
      (note.secondaryGorgonNeumeOffsetY ?? 0) +
        (adjustments.get(note.secondaryGorgonNeume)?.y ?? 0),
    );
  }
  pushMark(
    note.fthora,
    pageSetup.fthoraDefaultColor,
    pageSetup.fthoraDefaultStrokeWidth,
    note.fthoraOffsetX,
    note.fthoraOffsetY,
  );
  pushMark(
    note.secondaryFthora,
    pageSetup.fthoraDefaultColor,
    pageSetup.fthoraDefaultStrokeWidth,
    note.secondaryFthoraOffsetX,
    note.secondaryFthoraOffsetY,
  );
  pushMark(
    note.tertiaryFthora,
    pageSetup.fthoraDefaultColor,
    pageSetup.fthoraDefaultStrokeWidth,
    note.tertiaryFthoraOffsetX,
    note.tertiaryFthoraOffsetY,
  );
  pushMark(
    note.accidental,
    pageSetup.accidentalDefaultColor,
    pageSetup.accidentalDefaultStrokeWidth,
    note.accidentalOffsetX,
    note.accidentalOffsetY,
  );
  pushMark(
    note.secondaryAccidental,
    pageSetup.accidentalDefaultColor,
    pageSetup.accidentalDefaultStrokeWidth,
    note.secondaryAccidentalOffsetX,
    note.secondaryAccidentalOffsetY,
  );
  pushMark(
    note.tertiaryAccidental,
    pageSetup.accidentalDefaultColor,
    pageSetup.accidentalDefaultStrokeWidth,
    note.tertiaryAccidentalOffsetX,
    note.tertiaryAccidentalOffsetY,
  );
  if (note.noteIndicator && note.noteIndicatorNeume) {
    pushMark(
      note.noteIndicatorNeume,
      pageSetup.noteIndicatorDefaultColor,
      pageSetup.noteIndicatorDefaultStrokeWidth,
      note.noteIndicatorOffsetX,
      note.noteIndicatorOffsetY,
    );
  }
  pushMark(
    note.ison,
    pageSetup.isonDefaultColor,
    pageSetup.isonDefaultStrokeWidth,
    note.isonOffsetX,
    note.computedIsonOffsetY,
  );
  pushMark(
    note.measureNumber,
    pageSetup.measureNumberDefaultColor,
    pageSetup.measureNumberDefaultStrokeWidth,
    note.measureNumberOffsetX,
    note.measureNumberOffsetY,
  );
  if (barLeft && isBarLeftAbove) {
    pushMark(
      barLeft,
      pageSetup.measureBarDefaultColor,
      pageSetup.measureBarDefaultStrokeWidth,
      note.measureBarLeftOffsetX,
      note.measureBarLeftOffsetY,
    );
  }
  pushMark(
    note.tie,
    baseColor,
    pageSetup.neumeDefaultStrokeWidth,
    note.tieOffsetX,
    note.tieOffsetY,
  );

  const baseMapping = NeumeMappingService.getMapping(note.quantitativeNeume);
  const rawGlyphNames: SbmuflGlyphName[] = [
    baseMapping.glyphName,
    ...markSpecs.map((spec) => spec.glyphName),
  ];
  const resolvedGlyphNames = fontService.resolveContextualSubstitutions(
    fontFamily,
    rawGlyphNames,
  );
  const resolvedBaseGlyph = resolvedGlyphNames[0];

  let quantColor = baseColor;
  let quantStroke = pageSetup.neumeDefaultStrokeWidth;
  if (note.quantitativeNeume === QuantitativeNeume.Cross) {
    quantColor = pageSetup.crossDefaultColor;
    quantStroke = pageSetup.crossDefaultStrokeWidth;
  } else if (note.quantitativeNeume === QuantitativeNeume.Breath) {
    quantColor = pageSetup.breathDefaultColor;
    quantStroke = pageSetup.breathDefaultStrokeWidth;
  }

  drawGlyphText(
    ctx,
    getTextForGlyph(resolvedBaseGlyph),
    bodyX,
    baselineY,
    quantColor,
    quantStroke,
  );

  for (let i = 0; i < markSpecs.length; i++) {
    const spec = markSpecs[i];
    const resolvedMarkGlyph = resolvedGlyphNames[i + 1];
    const anchor = spec.detached
      ? { x: 0, y: 0 }
      : fontService.getMarkOffset(
          fontFamily,
          resolvedBaseGlyph,
          resolvedMarkGlyph,
        );
    const markX = bodyX + (anchor.x + spec.offsetX) * fontSize;
    const markY = baselineY + (anchor.y + spec.offsetY) * fontSize;
    drawGlyphText(
      ctx,
      getTextForGlyph(resolvedMarkGlyph),
      markX,
      markY,
      spec.color,
      spec.strokeWidth,
    );
  }

  const resolvedBaseAdvanceMeta = fontService.getAdvanceWidth(
    fontFamily,
    resolvedBaseGlyph,
  );
  const baseAdvance =
    typeof resolvedBaseAdvanceMeta === 'number' && resolvedBaseAdvanceMeta > 0
      ? resolvedBaseAdvanceMeta * fontSize
      : measureGlyphAdvance(ctx, fontFamily, fontSize, note.quantitativeNeume);
  let trailingX = bodyX + baseAdvance;

  if (note.vareia && rtl) {
    trailingX += note.vareiaInternalSpacing;
    drawGlyphText(
      ctx,
      getTextForNeume(VocalExpressionNeume.Vareia),
      trailingX + (note.vareiaOffsetX ?? 0) * fontSize,
      baselineY + (note.vareiaOffsetY ?? 0) * fontSize,
      baseColor,
      pageSetup.neumeDefaultStrokeWidth,
    );
    trailingX += measureGlyphAdvance(
      ctx,
      fontFamily,
      fontSize,
      VocalExpressionNeume.Vareia,
    );
  }

  const barRight = note.measureBarRight ?? note.computedMeasureBarRight;
  if (barRight) {
    const isTransferred =
      note.measureBarRight == null && note.computedMeasureBarRight != null;
    const rightBarBaseX = isTransferred
      ? originX + boxWidth + note.computedMeasureBarRightTrailingSpacing
      : trailingX + note.computedMeasureBarRightTrailingSpacing;
    const rightBarX =
      rightBarBaseX +
      note.computedMeasureBarRightOffsetX +
      (note.measureBarRightOffsetX ?? 0) * fontSize;
    const rightBarY = baselineY + (note.measureBarRightOffsetY ?? 0) * fontSize;
    drawGlyphText(
      ctx,
      getTextForNeume(barRight),
      rightBarX,
      rightBarY,
      pageSetup.measureBarDefaultColor,
      pageSetup.measureBarDefaultStrokeWidth,
    );
  }

  ctx.restore();

  if (alternateLine) {
    return;
  }

  // Draw lyrics, leading lyric hyphen, and melismas.
  drawNoteLyrics(ctx, note, originX, originY, boxWidth, renderCtx);

  // Draw alternate lines attached to this note.
  for (const altLine of note.alternateLines) {
    let altX = originX + altLine.x;
    const altY = originY + altLine.y;
    for (const child of altLine.elements) {
      if (child.elementType === ElementType.Note) {
        const altNote = child as NoteElement;
        drawNoteElement(ctx, altNote, pageSetup, renderCtx, {
          x: altX,
          y: altY,
          alternateLine: true,
        });
        altX += measureGlyphAdvance(
          ctx,
          fontFamily,
          pageSetup.alternateLineDefaultFontSize,
          altNote.quantitativeNeume,
        );
      }
    }
  }

  // Draw annotations attached to this note.
  if (note.annotations.length > 0) {
    const annStyle = resolveParagraphStyle(
      renderCtx.score.paragraphStyles,
      BUILT_IN_PARAGRAPH_STYLE_IDS.Annotation,
    );
    for (const annotation of note.annotations) {
      if (annotation.text) {
        drawRichHtmlBlock(
          ctx,
          annotation.text,
          originX + annotation.x,
          originY + annotation.y,
          pageSetup.pageWidth,
          annStyle,
          renderCtx,
          undefined,
          false,
        );
      }
    }
  }

  // Draw footnote reference marker if attached.
  drawFootnoteReferenceMarker(ctx, note, originX, originY, boxWidth, renderCtx);
}

function drawNoteLyrics(
  ctx: CanvasRenderingContext2D,
  note: NoteElement,
  originX: number,
  originY: number,
  boxWidth: number,
  renderCtx: PageRenderContext,
) {
  const { score } = renderCtx;
  const pageSetup = score.pageSetup;
  const rtl = pageSetup.melkiteRtl;
  const hasLyrics = note.lyrics.length > 0;
  const hasMelisma = note.melismaWidth > 0;
  const hasLeadingHyphen = note.showLeadingLyricHyphen;

  if (!hasLyrics && !hasMelisma && !hasLeadingHyphen) {
    return;
  }

  const resolvedStyle = resolveParagraphStyle(
    score.paragraphStyles,
    note.lyricsParagraphStyleId,
    note.getParagraphStyleOverrides(),
  );
  const resolvedFont = resolveFontStyle(
    resolvedStyle.fontFamily,
    resolvedStyle.fontStyle,
  );
  const fontFamilyCss = getFontFamilyWithFallback(
    resolvedFont.cssFontFamily,
    pageSetup.neumeDefaultFontFamily,
  );
  const fontCss = `${resolvedFont.cssFontStyle} normal ${resolvedFont.cssFontWeight} ${resolvedStyle.fontSize}px ${fontFamilyCss}`;
  const metrics = measureFontVerticalMetrics(
    ctx,
    fontCss,
    resolvedStyle.fontSize,
  );
  const lyricBaselineY = originY + note.lyricsVerticalOffset + metrics.ascent;

  ctx.save();
  ctx.font = fontCss;
  if (resolvedStyle.fontVariantCaps) {
    ctx.fontVariantCaps = (parseFontVariantCaps(
      resolvedStyle.fontVariantCaps,
    ) ?? 'normal') as CanvasFontVariantCaps;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const measuredLyricsWidth =
    note.lyricsWidth > 0
      ? note.lyricsWidth
      : ctx.measureText(note.lyrics).width;

  let lyricLeft: number;
  if (note.alignLeft) {
    lyricLeft = originX + note.lyricsHorizontalOffset;
  } else if (rtl) {
    lyricLeft =
      originX +
      (boxWidth - measuredLyricsWidth - note.lyricsHorizontalOffset) / 2;
  } else {
    lyricLeft =
      originX +
      (boxWidth - measuredLyricsWidth + note.lyricsHorizontalOffset) / 2;
  }

  if (hasLeadingHyphen) {
    drawGlyphText(
      ctx,
      '-',
      originX + note.leadingLyricHyphenOffset,
      lyricBaselineY,
      resolvedStyle.color,
      resolvedStyle.strokeWidth,
      resolvedStyle.strokeColor,
    );
  }

  if (hasLyrics) {
    drawGlyphText(
      ctx,
      note.lyrics,
      lyricLeft,
      lyricBaselineY,
      resolvedStyle.color,
      resolvedStyle.strokeWidth,
      resolvedStyle.strokeColor,
    );
    if (resolvedStyle.textDecoration === 'underline') {
      ctx.beginPath();
      ctx.strokeStyle = resolvedStyle.color;
      ctx.lineWidth = Math.max(1, resolvedStyle.fontSize * 0.06);
      const underlineY = lyricBaselineY + Math.max(1.5, metrics.descent * 0.35);
      ctx.moveTo(lyricLeft, underlineY);
      ctx.lineTo(lyricLeft + measuredLyricsWidth, underlineY);
      ctx.stroke();
    }
  }

  if (hasMelisma) {
    if (note.isHyphen && note.melismaText === '') {
      const containerLeft = note.isFullMelisma
        ? originX
        : lyricLeft + measuredLyricsWidth;
      for (const hyphenOffset of note.hyphenOffsets) {
        drawGlyphText(
          ctx,
          '-',
          containerLeft + hyphenOffset,
          lyricBaselineY,
          resolvedStyle.color,
          resolvedStyle.strokeWidth,
          resolvedStyle.strokeColor,
        );
      }
    } else if (!note.isHyphen && !rtl && note.melismaText === '') {
      const spacing = !note.isFullMelisma ? pageSetup.lyricsMelismaSpacing : 0;
      const startX = note.isFullMelisma
        ? originX
        : lyricLeft + measuredLyricsWidth + spacing;
      const lineWidth = Math.max(0, note.melismaWidth - spacing);
      if (lineWidth > 0) {
        ctx.beginPath();
        ctx.strokeStyle = resolvedStyle.color;
        ctx.lineWidth = pageSetup.lyricsMelismaThickness;
        ctx.moveTo(startX, lyricBaselineY);
        ctx.lineTo(startX + lineWidth, lyricBaselineY);
        ctx.stroke();
      }
    } else if (note.melismaText !== '') {
      const isTatweel = note.melismaText.endsWith(TATWEEL);
      const textX = rtl
        ? note.isFullMelisma
          ? originX + boxWidth - ctx.measureText(note.melismaText).width
          : lyricLeft - ctx.measureText(note.melismaText).width
        : note.isFullMelisma && !isTatweel
          ? originX
          : lyricLeft + measuredLyricsWidth;
      drawGlyphText(
        ctx,
        note.melismaText,
        textX,
        lyricBaselineY,
        resolvedStyle.color,
        resolvedStyle.strokeWidth,
        resolvedStyle.strokeColor,
      );
    }
  }

  ctx.restore();
}

function drawMartyriaElement(
  ctx: CanvasRenderingContext2D,
  martyria: MartyriaElement,
  pageSetup: PageSetup,
  renderCtx: PageRenderContext,
) {
  const fontFamily = pageSetup.neumeDefaultFontFamily;
  const fontSize = pageSetup.neumeDefaultFontSize;
  const rtl = pageSetup.melkiteRtl;
  const boxWidth =
    martyria.neumeWidth > 0 ? martyria.neumeWidth : martyria.width;
  const originX = rtl
    ? pageSetup.pageWidth - martyria.x - boxWidth
    : martyria.x;
  const verticalOffset =
    pageSetup.martyriaVerticalOffset + martyria.verticalOffset;
  const baselineY = martyria.y + verticalOffset + renderCtx.neumeBaselineOffset;

  ctx.save();
  ctx.font = `${fontSize}px "${fontFamily}"`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  if (martyria.error) {
    drawGlyphText(
      ctx,
      '?',
      originX,
      baselineY,
      pageSetup.martyriaDefaultColor,
      pageSetup.martyriaDefaultStrokeWidth,
    );
    ctx.restore();
    return;
  }

  let cursorX = originX;

  const isBarLeftAbove = martyria.measureBarLeft?.endsWith('Above') ?? false;
  if (martyria.measureBarLeft && !isBarLeftAbove) {
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.measureBarLeft),
      cursorX + martyria.computedMeasureBarLeftOffsetX,
      baselineY,
      pageSetup.measureBarDefaultColor,
      pageSetup.measureBarDefaultStrokeWidth,
    );
    cursorX +=
      measureGlyphAdvance(ctx, fontFamily, fontSize, martyria.measureBarLeft) +
      martyria.computedMeasureBarLeftLeadingSpacing;
  }

  if (martyria.tempoLeft) {
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.tempoLeft),
      cursorX + martyria.computedTempoLeftOffsetX,
      baselineY,
      pageSetup.tempoDefaultColor,
      pageSetup.tempoDefaultStrokeWidth,
    );
    cursorX +=
      measureGlyphAdvance(ctx, fontFamily, fontSize, martyria.tempoLeft) +
      martyria.tempoLeftSpacing;
  }

  const bodyX = cursorX;
  const noteGlyph = NeumeMappingService.getMapping(martyria.note).glyphName;
  const rootGlyph = NeumeMappingService.getMapping(martyria.rootSign).glyphName;

  drawGlyphText(
    ctx,
    getTextForNeume(martyria.note),
    bodyX,
    baselineY,
    pageSetup.martyriaDefaultColor,
    pageSetup.martyriaDefaultStrokeWidth,
  );

  const rootAnchor = fontService.getMarkOffset(
    fontFamily,
    noteGlyph,
    rootGlyph,
  );
  drawGlyphText(
    ctx,
    getTextForNeume(martyria.rootSign),
    bodyX + rootAnchor.x * fontSize,
    baselineY + rootAnchor.y * fontSize,
    pageSetup.martyriaDefaultColor,
    pageSetup.martyriaDefaultStrokeWidth,
  );

  if (martyria.fthora) {
    const fthoraGlyph = NeumeMappingService.getMapping(
      martyria.fthora,
    ).glyphName;
    const fthoraAnchor = fontService.getMarkOffset(
      fontFamily,
      noteGlyph,
      fthoraGlyph,
    );
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.fthora),
      bodyX + fthoraAnchor.x * fontSize,
      baselineY + fthoraAnchor.y * fontSize,
      pageSetup.fthoraDefaultColor,
      pageSetup.fthoraDefaultStrokeWidth,
    );
  }

  const overlays = martyriaOverlays(martyria, fontFamily);
  if (martyria.tempo) {
    const overlay = overlays.get(martyria.tempo);
    const tempoX = bodyX + (overlay?.x ?? 0) * fontSize;
    const tempoY = baselineY + (overlay?.y ?? 0) * fontSize;
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.tempo),
      tempoX,
      tempoY,
      pageSetup.tempoDefaultColor,
      pageSetup.tempoDefaultStrokeWidth,
    );
  }
  if (martyria.measureBarLeft && isBarLeftAbove) {
    const overlay = overlays.get(martyria.measureBarLeft);
    const barX = bodyX + (overlay?.x ?? 0) * fontSize;
    const barY = baselineY + (overlay?.y ?? 0) * fontSize;
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.measureBarLeft),
      barX,
      barY,
      pageSetup.measureBarDefaultColor,
      pageSetup.measureBarDefaultStrokeWidth,
    );
  }

  cursorX =
    bodyX + measureGlyphAdvance(ctx, fontFamily, fontSize, martyria.note);

  if (martyria.quantitativeNeume && martyria.alignRight) {
    cursorX += martyria.quantitativeNeumeSpacing;
    const quantGlyph = NeumeMappingService.getMapping(
      martyria.quantitativeNeume,
    ).glyphName;
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.quantitativeNeume),
      cursorX,
      baselineY,
      pageSetup.neumeDefaultColor,
      pageSetup.neumeDefaultStrokeWidth,
    );
    if (martyria.quantitativeNeumeFthora) {
      const qFthoraGlyph = NeumeMappingService.getMapping(
        martyria.quantitativeNeumeFthora,
      ).glyphName;
      const qAnchor = fontService.getMarkOffset(
        fontFamily,
        quantGlyph,
        qFthoraGlyph,
      );
      drawGlyphText(
        ctx,
        getTextForNeume(martyria.quantitativeNeumeFthora),
        cursorX + qAnchor.x * fontSize,
        baselineY + qAnchor.y * fontSize,
        pageSetup.fthoraDefaultColor,
        pageSetup.fthoraDefaultStrokeWidth,
      );
    }
    cursorX += measureGlyphAdvance(
      ctx,
      fontFamily,
      fontSize,
      martyria.quantitativeNeume,
    );
  }

  if (martyria.tempoRight) {
    cursorX += martyria.tempoRightSpacing;
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.tempoRight),
      cursorX,
      baselineY,
      pageSetup.tempoDefaultColor,
      pageSetup.tempoDefaultStrokeWidth,
    );
    cursorX += measureGlyphAdvance(
      ctx,
      fontFamily,
      fontSize,
      martyria.tempoRight,
    );
  }

  if (martyria.measureBarRight) {
    drawGlyphText(
      ctx,
      getTextForNeume(martyria.measureBarRight),
      cursorX +
        martyria.computedMeasureBarRightTrailingSpacing +
        martyria.computedMeasureBarRightOffsetX,
      baselineY,
      pageSetup.measureBarDefaultColor,
      pageSetup.measureBarDefaultStrokeWidth,
    );
  }

  ctx.restore();

  drawFootnoteReferenceMarker(
    ctx,
    martyria,
    originX,
    martyria.y,
    boxWidth,
    renderCtx,
  );
}

function drawTempoElement(
  ctx: CanvasRenderingContext2D,
  tempo: TempoElement,
  pageSetup: PageSetup,
  renderCtx: PageRenderContext,
) {
  const fontFamily = pageSetup.neumeDefaultFontFamily;
  const fontSize = pageSetup.neumeDefaultFontSize;
  const boxWidth = tempo.neumeWidth > 0 ? tempo.neumeWidth : tempo.width;
  const originX = pageSetup.melkiteRtl
    ? pageSetup.pageWidth - tempo.x - boxWidth
    : tempo.x;
  const baselineY = tempo.y + renderCtx.neumeBaselineOffset;

  ctx.save();
  ctx.font = `${fontSize}px "${fontFamily}"`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawGlyphText(
    ctx,
    getTextForNeume(tempo.neume),
    originX,
    baselineY,
    pageSetup.tempoDefaultColor,
    pageSetup.tempoDefaultStrokeWidth,
  );
  ctx.restore();
}

function drawModeKeyElement(
  ctx: CanvasRenderingContext2D,
  modeKey: ModeKeyElement,
  pageSetup: PageSetup,
) {
  const fontFamily =
    modeKey.computedFontFamily || pageSetup.neumeDefaultFontFamily;
  const fontSize = modeKey.computedFontSize || pageSetup.modeKeyDefaultFontSize;
  const color = modeKey.computedColor || pageSetup.modeKeyDefaultColor;
  const strokeWidth = modeKey.computedStrokeWidth;
  const originX = pageSetup.melkiteRtl
    ? pageSetup.pageWidth - modeKey.x - modeKey.width
    : modeKey.x;

  ctx.save();
  ctx.font = `${fontSize}px "${fontFamily}"`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const metrics = fontService.getMetrics(fontFamily);
  const measured = measureFontVerticalMetrics(ctx, ctx.font, fontSize);
  const baselineY =
    modeKey.y + metrics.ascent * fontSize + (measured.height - fontSize) / 2;

  if (modeKey.rhythmOnly) {
    ctx.font = `${fontSize * 0.6}px sans-serif`;
    ctx.fillStyle = color;
    const label = 'Rhythm';
    const labelWidth = ctx.measureText(label).width;
    const x =
      modeKey.alignment === TextBoxAlignment.Center
        ? originX + (modeKey.width - labelWidth) / 2
        : modeKey.alignment === TextBoxAlignment.Right
          ? originX + modeKey.width - labelWidth
          : originX;
    ctx.fillText(label, x, baselineY);
    ctx.restore();
    return;
  }

  interface ModeRunItem {
    neume: Neume;
    color: string;
    strokeWidth: number;
    marginLeft: number;
    offsetY: number;
    attachedToPrevBase: boolean;
  }

  const items: ModeRunItem[] = [];
  const pushBase = (
    neume: Neume | null | undefined,
    itemColor = color,
    itemStroke = strokeWidth,
    marginLeft = 0,
    offsetY = 0,
  ) => {
    if (neume != null) {
      items.push({
        neume,
        color: itemColor,
        strokeWidth: itemStroke,
        marginLeft,
        offsetY,
        attachedToPrevBase: false,
      });
    }
  };
  const pushMark = (
    neume: Neume | null | undefined,
    itemColor = color,
    itemStroke = strokeWidth,
  ) => {
    if (neume != null) {
      items.push({
        neume,
        color: itemColor,
        strokeWidth: itemStroke,
        marginLeft: 0,
        offsetY: 0,
        attachedToPrevBase: true,
      });
    }
  };

  pushBase(ModeSign.Ekhos);
  if (modeKey.isPlagal) {
    pushBase(ModeSign.Plagal);
  }
  if (modeKey.isVarys) {
    pushBase(ModeSign.Varys);
  }
  pushBase(modeKey.martyria);
  if (modeKey.note != null) {
    pushBase(modeKey.note);
    pushMark(modeKey.fthoraAboveNote);
    pushMark(modeKey.quantitativeNeumeAboveNote);
  }
  if (modeKey.note2 != null) {
    pushBase(modeKey.note2);
    pushMark(modeKey.fthoraAboveNote2);
    pushMark(modeKey.quantitativeNeumeAboveNote2);
  }
  if (modeKey.quantitativeNeumeRight != null) {
    const glue = fontSize * fontService.getStandardGlue(fontFamily).width;
    pushBase(modeKey.quantitativeNeumeRight, color, strokeWidth, glue);
    pushMark(modeKey.fthoraAboveQuantitativeNeumeRight);
  }
  if (modeKey.tempo != null && !modeKey.tempoAlignRight) {
    pushBase(
      modeKey.tempo,
      pageSetup.tempoDefaultColor,
      pageSetup.tempoDefaultStrokeWidth,
      8,
      -0.45 * fontSize,
    );
  }

  // Measure total horizontal width of the primary mode key run.
  let totalWidth = 0;
  for (const item of items) {
    if (!item.attachedToPrevBase) {
      totalWidth +=
        item.marginLeft +
        measureGlyphAdvance(ctx, fontFamily, fontSize, item.neume);
    }
  }

  let cursorX: number;
  if (modeKey.alignment === TextBoxAlignment.Center) {
    cursorX = originX + (modeKey.width - totalWidth) / 2;
  } else if (modeKey.alignment === TextBoxAlignment.Right) {
    cursorX = originX + modeKey.width - totalWidth;
  } else {
    cursorX = originX;
  }

  let lastBaseX = cursorX;
  let lastBaseGlyph: SbmuflGlyphName | null = null;

  for (const item of items) {
    const mapping = NeumeMappingService.getMapping(item.neume);
    if (!mapping) {
      continue;
    }
    if (item.attachedToPrevBase && lastBaseGlyph != null) {
      const anchor = fontService.getMarkOffset(
        fontFamily,
        lastBaseGlyph,
        mapping.glyphName,
      );
      drawGlyphText(
        ctx,
        getTextForNeume(item.neume),
        lastBaseX + anchor.x * fontSize,
        baselineY + anchor.y * fontSize,
        item.color,
        item.strokeWidth,
      );
    } else {
      cursorX += item.marginLeft;
      drawGlyphText(
        ctx,
        getTextForNeume(item.neume),
        cursorX,
        baselineY + item.offsetY,
        item.color,
        item.strokeWidth,
      );
      lastBaseX = cursorX;
      lastBaseGlyph = mapping.glyphName;
      cursorX += measureGlyphAdvance(ctx, fontFamily, fontSize, item.neume);
    }
  }

  // Draw right-aligned ambitus and/or right-aligned tempo.
  if (
    modeKey.showAmbitus ||
    (modeKey.tempo != null && modeKey.tempoAlignRight)
  ) {
    let rightX = originX + modeKey.width;
    if (modeKey.tempo != null && modeKey.tempoAlignRight) {
      const tempoW = measureGlyphAdvance(
        ctx,
        fontFamily,
        fontSize,
        modeKey.tempo,
      );
      rightX -= tempoW;
      drawGlyphText(
        ctx,
        getTextForNeume(modeKey.tempo),
        rightX,
        baselineY - 0.45 * fontSize,
        pageSetup.tempoDefaultColor,
        pageSetup.tempoDefaultStrokeWidth,
      );
      rightX -= 8;
    }

    if (modeKey.showAmbitus) {
      const ambitusY = baselineY - 0.45 * fontSize - 4;
      const parenFont = `${fontSize}px Arial, Helvetica, sans-serif`;
      const lowNoteW = measureGlyphAdvance(
        ctx,
        fontFamily,
        fontSize,
        modeKey.ambitusLowNote,
      );
      const highNoteW = measureGlyphAdvance(
        ctx,
        fontFamily,
        fontSize,
        modeKey.ambitusHighNote,
      );
      ctx.font = parenFont;
      const openW = ctx.measureText('(').width;
      const dashW = ctx.measureText('-').width;
      const closeW = ctx.measureText(')').width;
      const ambitusW =
        openW + 4 + lowNoteW + 10 + dashW + 10 + highNoteW + 4 + closeW;
      let ax = rightX - ambitusW;

      ctx.fillStyle = color;
      ctx.fillText('(', ax, baselineY - 4);
      ax += openW + 4;

      ctx.font = `${fontSize}px "${fontFamily}"`;
      drawGlyphText(
        ctx,
        getTextForNeume(modeKey.ambitusLowNote),
        ax,
        ambitusY,
        pageSetup.martyriaDefaultColor,
        pageSetup.martyriaDefaultStrokeWidth,
      );
      const lowAnchor = fontService.getMarkOffset(
        fontFamily,
        NeumeMappingService.getMapping(modeKey.ambitusLowNote).glyphName,
        NeumeMappingService.getMapping(modeKey.ambitusLowRootSign).glyphName,
      );
      drawGlyphText(
        ctx,
        getTextForNeume(modeKey.ambitusLowRootSign),
        ax + lowAnchor.x * fontSize,
        ambitusY + lowAnchor.y * fontSize,
        pageSetup.martyriaDefaultColor,
        pageSetup.martyriaDefaultStrokeWidth,
      );
      ax += lowNoteW + 10;

      ctx.font = parenFont;
      ctx.fillStyle = color;
      ctx.fillText('-', ax, baselineY - 4);
      ax += dashW + 10;

      ctx.font = `${fontSize}px "${fontFamily}"`;
      drawGlyphText(
        ctx,
        getTextForNeume(modeKey.ambitusHighNote),
        ax,
        ambitusY,
        pageSetup.martyriaDefaultColor,
        pageSetup.martyriaDefaultStrokeWidth,
      );
      const highAnchor = fontService.getMarkOffset(
        fontFamily,
        NeumeMappingService.getMapping(modeKey.ambitusHighNote).glyphName,
        NeumeMappingService.getMapping(modeKey.ambitusHighRootSign).glyphName,
      );
      drawGlyphText(
        ctx,
        getTextForNeume(modeKey.ambitusHighRootSign),
        ax + highAnchor.x * fontSize,
        ambitusY + highAnchor.y * fontSize,
        pageSetup.martyriaDefaultColor,
        pageSetup.martyriaDefaultStrokeWidth,
      );
      ax += highNoteW + 4;

      ctx.font = parenFont;
      ctx.fillStyle = color;
      ctx.fillText(')', ax, baselineY - 4);
    }
  }

  ctx.restore();
}

function drawDropCapElement(
  ctx: CanvasRenderingContext2D,
  dropCap: DropCapElement,
  pageSetup: PageSetup,
) {
  if (!dropCap.content) {
    return;
  }
  const fontFamilyCss = getFontFamilyWithFallback(
    dropCap.computedFontFamily || 'Source Serif',
  );
  const fontCss = `${dropCap.computedFontStyle} normal ${dropCap.computedFontWeight} ${dropCap.computedFontSize}px ${fontFamilyCss}`;
  const metrics = measureFontVerticalMetrics(
    ctx,
    fontCss,
    dropCap.computedFontSize,
  );
  const boxWidth =
    dropCap.contentWidth > 0 ? dropCap.contentWidth : dropCap.width;
  const originX = pageSetup.melkiteRtl
    ? pageSetup.pageWidth - dropCap.x - boxWidth
    : dropCap.x;

  ctx.save();
  ctx.font = fontCss;
  if (dropCap.computedFontVariantCaps) {
    ctx.fontVariantCaps = (parseFontVariantCaps(
      dropCap.computedFontVariantCaps,
    ) ?? 'normal') as CanvasFontVariantCaps;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawGlyphText(
    ctx,
    dropCap.content,
    originX,
    dropCap.y + metrics.ascent,
    dropCap.computedColor,
    dropCap.computedStrokeWidth,
    dropCap.computedStrokeColor,
  );
  ctx.restore();
}

function drawWrappedPlainText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  alignment: TextBoxAlignment,
  lineHeightPx: number,
  ascent: number,
  color: string,
  strokeWidth: number,
  strokeColor: string,
  underline: boolean,
  descent: number,
) {
  if (!text) {
    return;
  }
  const paragraphs = text.split(/\r?\n/);
  let currentY = y;

  for (const para of paragraphs) {
    const words = para.split(/(\s+)/);
    const lines: string[] = [];
    let currentLine = '';

    for (const token of words) {
      if (!token) {
        continue;
      }
      const candidate = currentLine + token;
      if (
        currentLine.trim().length > 0 &&
        maxWidth > 0 &&
        ctx.measureText(candidate).width > maxWidth
      ) {
        lines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
      } else {
        currentLine = candidate;
      }
    }
    lines.push(currentLine);

    for (const lineText of lines) {
      const lineWidth = ctx.measureText(lineText).width;
      let drawX = x;
      if (alignment === TextBoxAlignment.Center) {
        drawX = x + (maxWidth - lineWidth) / 2;
      } else if (alignment === TextBoxAlignment.Right) {
        drawX = x + maxWidth - lineWidth;
      }

      const baselineY = currentY + ascent;
      drawGlyphText(
        ctx,
        lineText,
        drawX,
        baselineY,
        color,
        strokeWidth,
        strokeColor,
      );

      if (underline && lineWidth > 0) {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, lineHeightPx * 0.05);
        const underlineY = baselineY + Math.max(1.5, descent * 0.35);
        ctx.moveTo(drawX, underlineY);
        ctx.lineTo(drawX + lineWidth, underlineY);
        ctx.stroke();
      }

      currentY += lineHeightPx;
    }
  }
}

function drawTextBoxElement(
  ctx: CanvasRenderingContext2D,
  textBox: TextBoxElement,
  pageSetup: PageSetup,
  metadata?: TokenMetadata,
  overridePos?: { x: number; y: number; width: number },
) {
  const fontFamilyCss = getFontFamilyWithFallback(
    textBox.computedFontFamily || 'Source Serif',
  );
  const fontSize = textBox.computedFontSize;
  const fontCss = `${textBox.computedFontStyle} normal ${textBox.computedFontWeight} ${fontSize}px ${fontFamilyCss}`;
  const metrics = measureFontVerticalMetrics(ctx, fontCss, fontSize);
  const lineHeightPx =
    textBox.computedLineHeight != null
      ? textBox.computedLineHeight * fontSize
      : metrics.height;
  const width = overridePos?.width ?? textBox.width;
  const originX =
    overridePos != null
      ? overridePos.x
      : pageSetup.melkiteRtl
        ? pageSetup.pageWidth - textBox.x - width
        : textBox.x;
  const originY = overridePos != null ? overridePos.y : textBox.y;

  const resolveText = (raw: string, align: TextBoxAlignment) =>
    metadata ? replaceTokens(raw, metadata, align) : raw;

  ctx.save();
  ctx.font = fontCss;
  if (textBox.computedFontVariantCaps) {
    ctx.fontVariantCaps = (parseFontVariantCaps(
      textBox.computedFontVariantCaps,
    ) ?? 'normal') as CanvasFontVariantCaps;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  if (textBox.multipanel) {
    drawWrappedPlainText(
      ctx,
      resolveText(textBox.contentLeft, TextBoxAlignment.Left),
      originX,
      originY,
      width,
      TextBoxAlignment.Left,
      lineHeightPx,
      metrics.ascent,
      textBox.computedColor,
      textBox.computedStrokeWidth,
      textBox.computedStrokeColor,
      textBox.computedUnderline,
      metrics.descent,
    );
    drawWrappedPlainText(
      ctx,
      resolveText(textBox.contentCenter, TextBoxAlignment.Center),
      originX,
      originY,
      width,
      TextBoxAlignment.Center,
      lineHeightPx,
      metrics.ascent,
      textBox.computedColor,
      textBox.computedStrokeWidth,
      textBox.computedStrokeColor,
      textBox.computedUnderline,
      metrics.descent,
    );
    drawWrappedPlainText(
      ctx,
      resolveText(textBox.contentRight, TextBoxAlignment.Right),
      originX,
      originY,
      width,
      TextBoxAlignment.Right,
      lineHeightPx,
      metrics.ascent,
      textBox.computedColor,
      textBox.computedStrokeWidth,
      textBox.computedStrokeColor,
      textBox.computedUnderline,
      metrics.descent,
    );
  } else if (textBox.inline) {
    const topContent = resolveText(textBox.content, textBox.computedAlignment);
    const bottomContent = resolveText(
      textBox.contentBottom,
      textBox.computedAlignment,
    );
    const topY = originY + Math.max(0, (textBox.height - lineHeightPx) / 2);
    drawWrappedPlainText(
      ctx,
      topContent,
      originX,
      topY,
      width,
      textBox.computedAlignment,
      lineHeightPx,
      metrics.ascent,
      textBox.computedColor,
      textBox.computedStrokeWidth,
      textBox.computedStrokeColor,
      textBox.computedUnderline,
      metrics.descent,
    );
    if (bottomContent) {
      drawWrappedPlainText(
        ctx,
        bottomContent,
        originX,
        originY + textBox.height + pageSetup.lyricsVerticalOffset,
        width,
        textBox.computedAlignment,
        lineHeightPx,
        metrics.ascent,
        textBox.computedColor,
        textBox.computedStrokeWidth,
        textBox.computedStrokeColor,
        textBox.computedUnderline,
        metrics.descent,
      );
    }
  } else {
    drawWrappedPlainText(
      ctx,
      resolveText(textBox.content, textBox.computedAlignment),
      originX,
      originY,
      width,
      textBox.computedAlignment,
      lineHeightPx,
      metrics.ascent,
      textBox.computedColor,
      textBox.computedStrokeWidth,
      textBox.computedStrokeColor,
      textBox.computedUnderline,
      metrics.descent,
    );
  }

  ctx.restore();
}

interface RichRun {
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  fontStyle: string;
  color: string;
  underline: boolean;
}

function parseCssSizeToPx(raw: string, fallback: number): number {
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  if (raw.trim().endsWith('pt')) {
    return (value * 96) / 72;
  }
  if (raw.trim().endsWith('em')) {
    return value * fallback;
  }
  return value;
}

function drawRichHtmlBlock(
  ctx: CanvasRenderingContext2D,
  html: string,
  originX: number,
  originY: number,
  maxWidth: number,
  fallbackStyle: ReturnType<typeof resolveParagraphStyle>,
  renderCtx: PageRenderContext,
  metadata?: TokenMetadata,
  inlineBox = false,
  overrideAlignment?: TextBoxAlignment,
) {
  if (!html || typeof DOMParser === 'undefined') {
    return;
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = Array.from(doc.body.children);
  const blockNodes: Element[] = blocks.length > 0 ? blocks : [doc.body];
  const neumeFallback = getLegacyNeumeFontFamily(
    renderCtx.score.pageSetup.neumeDefaultFontFamily,
  );

  let cursorY = originY;

  for (const block of blockNodes) {
    let paraStyle = fallbackStyle;
    for (const className of Array.from(block.classList)) {
      const styleId = richTextParagraphStyleIdFromClassName(className);
      if (styleId != null) {
        paraStyle = resolveParagraphStyle(
          renderCtx.score.paragraphStyles,
          styleId,
        );
        break;
      }
    }

    const htmlBlock = block as HTMLElement;
    const inlineAlign = htmlBlock.style?.textAlign;
    const alignment: TextBoxAlignment =
      overrideAlignment ??
      (inlineAlign === 'center'
        ? TextBoxAlignment.Center
        : inlineAlign === 'right'
          ? TextBoxAlignment.Right
          : inlineAlign === 'left'
            ? TextBoxAlignment.Left
            : paraStyle.alignment);

    const baseResolved = resolveFontStyle(
      paraStyle.fontFamily,
      paraStyle.fontStyle,
    );
    const baseState = {
      fontFamily: getFontFamilyWithFallback(baseResolved.cssFontFamily),
      fontSize: paraStyle.fontSize,
      fontWeight: baseResolved.cssFontWeight,
      fontStyle: baseResolved.cssFontStyle,
      color: paraStyle.color,
      underline: paraStyle.textDecoration === 'underline',
    };

    const runs: RichRun[] = [];
    const walk = (node: Node, state: typeof baseState) => {
      if (node.nodeType === Node.TEXT_NODE) {
        let text = node.textContent ?? '';
        if (metadata) {
          text = replaceTokens(text, metadata, alignment);
        }
        if (text.length > 0) {
          runs.push({ text, ...state });
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return;
      }
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === 'br') {
        runs.push({ text: '\n', ...state });
        return;
      }

      const nextState = { ...state };
      if (tag === 'strong' || tag === 'b') {
        nextState.fontWeight = '700';
      }
      if (tag === 'em' || tag === 'i') {
        nextState.fontStyle = 'italic';
      }
      if (tag === 'u') {
        nextState.underline = true;
      }
      if (el.classList.contains('neume')) {
        nextState.fontFamily = `"${neumeFallback}", "${renderCtx.score.pageSetup.neumeDefaultFontFamily}"`;
      }
      if (el.style) {
        if (el.style.color) {
          nextState.color = el.style.color;
        }
        if (el.style.fontFamily) {
          nextState.fontFamily = el.style.fontFamily;
        }
        if (el.style.fontSize) {
          nextState.fontSize = parseCssSizeToPx(
            el.style.fontSize,
            state.fontSize,
          );
        }
        if (el.style.fontWeight) {
          nextState.fontWeight = el.style.fontWeight;
        }
        if (el.style.fontStyle) {
          nextState.fontStyle = el.style.fontStyle;
        }
        if (el.style.textDecoration?.includes('underline')) {
          nextState.underline = true;
        }
      }

      for (const child of Array.from(el.childNodes)) {
        walk(child, nextState);
      }
    };

    walk(block, baseState);

    // Split runs into wrapped visual lines.
    interface RunPiece extends RichRun {
      width: number;
      ascent: number;
      height: number;
    }

    const lines: RunPiece[][] = [[]];
    let lineWidth = 0;

    for (const run of runs) {
      if (run.text === '\n') {
        lines.push([]);
        lineWidth = 0;
        continue;
      }
      const fontCss = `${run.fontStyle} normal ${run.fontWeight} ${run.fontSize}px ${run.fontFamily}`;
      ctx.font = fontCss;
      const metrics = measureFontVerticalMetrics(ctx, fontCss, run.fontSize);
      const tokens = inlineBox ? [run.text] : run.text.split(/(\s+)/);

      for (const token of tokens) {
        if (!token) {
          continue;
        }
        const width = ctx.measureText(token).width;
        if (
          !inlineBox &&
          lines[lines.length - 1].length > 0 &&
          maxWidth > 0 &&
          lineWidth + width > maxWidth &&
          token.trim().length > 0
        ) {
          lines.push([]);
          lineWidth = 0;
        }
        lines[lines.length - 1].push({
          ...run,
          text: token,
          width,
          ascent: metrics.ascent,
          height: metrics.height,
        });
        lineWidth += width;
      }
    }

    for (const pieces of lines) {
      const totalLineW = pieces.reduce((acc, p) => acc + p.width, 0);
      const maxAscent = pieces.reduce(
        (acc, p) => Math.max(acc, p.ascent),
        paraStyle.fontSize * 0.8,
      );
      const maxHeight = pieces.reduce(
        (acc, p) => Math.max(acc, p.height),
        paraStyle.fontSize * 1.2,
      );
      const lineStep =
        paraStyle.lineHeight != null
          ? paraStyle.lineHeight * paraStyle.fontSize
          : maxHeight;

      let drawX = originX;
      if (alignment === TextBoxAlignment.Center) {
        drawX = originX + (maxWidth - totalLineW) / 2;
      } else if (alignment === TextBoxAlignment.Right) {
        drawX = originX + maxWidth - totalLineW;
      }

      const baselineY = cursorY + maxAscent;
      for (const piece of pieces) {
        ctx.font = `${piece.fontStyle} normal ${piece.fontWeight} ${piece.fontSize}px ${piece.fontFamily}`;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        ctx.fillStyle = piece.color;
        ctx.fillText(piece.text, drawX, baselineY);
        if (piece.underline && piece.width > 0) {
          ctx.beginPath();
          ctx.strokeStyle = piece.color;
          ctx.lineWidth = Math.max(1, piece.fontSize * 0.06);
          ctx.moveTo(drawX, baselineY + 2);
          ctx.lineTo(drawX + piece.width, baselineY + 2);
          ctx.stroke();
        }
        drawX += piece.width;
      }

      cursorY += lineStep;
    }
  }
}

function drawRichTextBoxElement(
  ctx: CanvasRenderingContext2D,
  richBox: RichTextBoxElement,
  renderCtx: PageRenderContext,
  metadata?: TokenMetadata,
  overridePos?: { x: number; y: number; width: number },
) {
  const { score } = renderCtx;
  const pageSetup = score.pageSetup;
  const fallbackStyle = resolveParagraphStyle(
    score.paragraphStyles,
    getTextBoxParagraphStyleFallbackId(richBox.inline),
  );
  const width = overridePos?.width ?? richBox.width;
  const originX =
    overridePos != null
      ? overridePos.x
      : pageSetup.melkiteRtl
        ? pageSetup.pageWidth - richBox.x - width
        : richBox.x;
  const originY = overridePos != null ? overridePos.y : richBox.y;

  ctx.save();
  if (richBox.multipanel) {
    drawRichHtmlBlock(
      ctx,
      richBox.contentLeft,
      originX,
      originY,
      width,
      fallbackStyle,
      renderCtx,
      metadata,
      false,
      TextBoxAlignment.Left,
    );
    drawRichHtmlBlock(
      ctx,
      richBox.contentCenter,
      originX,
      originY,
      width,
      fallbackStyle,
      renderCtx,
      metadata,
      false,
      TextBoxAlignment.Center,
    );
    drawRichHtmlBlock(
      ctx,
      richBox.contentRight,
      originX,
      originY,
      width,
      fallbackStyle,
      renderCtx,
      metadata,
      false,
      TextBoxAlignment.Right,
    );
  } else if (richBox.inline) {
    drawRichHtmlBlock(
      ctx,
      richBox.content,
      originX,
      originY + richBox.offsetYTop,
      width,
      fallbackStyle,
      renderCtx,
      metadata,
      true,
    );
    if (richBox.contentBottom) {
      drawRichHtmlBlock(
        ctx,
        richBox.contentBottom,
        originX,
        originY +
          richBox.height +
          pageSetup.lyricsVerticalOffset +
          richBox.offsetYBottom,
        width,
        fallbackStyle,
        renderCtx,
        metadata,
        true,
      );
    }
  } else {
    drawRichHtmlBlock(
      ctx,
      richBox.content,
      originX,
      originY,
      width,
      fallbackStyle,
      renderCtx,
      metadata,
      false,
    );
  }
  ctx.restore();
}

function drawImageBoxElement(
  ctx: CanvasRenderingContext2D,
  imageBox: ImageBoxElement,
  pageSetup: PageSetup,
  images: Map<string, HTMLImageElement>,
) {
  const img = images.get(imageBox.data);
  if (!img) {
    return;
  }
  const containerX = pageSetup.melkiteRtl
    ? pageSetup.pageWidth - imageBox.x - imageBox.width
    : imageBox.x;
  let drawX = containerX;
  if (imageBox.alignment === TextBoxAlignment.Center) {
    drawX = containerX + (imageBox.width - imageBox.imageWidth) / 2;
  } else if (imageBox.alignment === TextBoxAlignment.Right) {
    drawX = containerX + imageBox.width - imageBox.imageWidth;
  }
  ctx.drawImage(
    img,
    drawX,
    imageBox.y,
    imageBox.imageWidth,
    imageBox.imageHeight,
  );
}

function drawFootnoteReferenceMarker(
  ctx: CanvasRenderingContext2D,
  element: FootnoteAnchorElement,
  originX: number,
  originY: number,
  boxWidth: number,
  renderCtx: PageRenderContext,
) {
  if (element.footnoteMarker == null) {
    return;
  }
  const { score } = renderCtx;
  const pageSetup = score.pageSetup;
  const style = footnoteMarkerStyle(score.paragraphStyles, 'reference');
  const fontCss = resolveFontCss(style);
  const metrics = measureFontVerticalMetrics(ctx, fontCss, style.fontSize);
  const label = footnoteMarkerText(
    element.footnoteMarker,
    pageSetup.footnoteReferenceParentheses,
  );

  ctx.save();
  ctx.font = fontCss;
  ctx.textBaseline = 'alphabetic';
  const labelW = ctx.measureText(label).width;
  const x = pageSetup.melkiteRtl
    ? originX + boxWidth - element.footnoteMarkerOffset - labelW
    : originX + element.footnoteMarkerOffset;
  drawGlyphText(
    ctx,
    label,
    x,
    originY + element.footnoteMarkerTop + metrics.ascent,
    style.color,
    style.strokeWidth,
    style.strokeColor,
  );
  ctx.restore();
}

function drawScoreElement(
  ctx: CanvasRenderingContext2D,
  element: ScoreElement,
  renderCtx: PageRenderContext,
  metadata?: TokenMetadata,
) {
  const pageSetup = renderCtx.score.pageSetup;
  switch (element.elementType) {
    case ElementType.Note:
      drawNoteElement(ctx, element as NoteElement, pageSetup, renderCtx);
      break;
    case ElementType.Martyria:
      drawMartyriaElement(
        ctx,
        element as MartyriaElement,
        pageSetup,
        renderCtx,
      );
      break;
    case ElementType.Tempo:
      drawTempoElement(ctx, element as TempoElement, pageSetup, renderCtx);
      break;
    case ElementType.ModeKey:
      drawModeKeyElement(ctx, element as ModeKeyElement, pageSetup);
      break;
    case ElementType.DropCap:
      drawDropCapElement(ctx, element as DropCapElement, pageSetup);
      break;
    case ElementType.TextBox:
      drawTextBoxElement(ctx, element as TextBoxElement, pageSetup, metadata);
      break;
    case ElementType.RichTextBox:
      drawRichTextBoxElement(
        ctx,
        element as RichTextBoxElement,
        renderCtx,
        metadata,
      );
      break;
    case ElementType.ImageBox:
      drawImageBoxElement(
        ctx,
        element as ImageBoxElement,
        pageSetup,
        renderCtx.images,
      );
      break;
    default:
      break;
  }
}

function buildTokenMetadata(
  score: Score,
  pages: readonly Page[],
  pageIndex: number,
  runningMarkers: readonly RunningMarkerPageMetadata[],
): TokenMetadata {
  const page = pages[pageIndex];
  const marker = runningMarkers[pageIndex] ?? {
    chapter: '',
    section: '',
    isChapterOpening: false,
  };
  const numberOfPages = getDisplayedPageNumber(
    score.pageSetup,
    pages.at(-1)?.physicalPageNumber ?? pages.length,
  );
  return {
    pageNumber: getDisplayedPageNumber(
      score.pageSetup,
      page.physicalPageNumber,
    ),
    numberOfPages,
    numerals: score.pageSetup.numerals,
    fileName: '',
    filePath: '',
    title: score.documentProperties.title,
    author: score.documentProperties.author,
    chapter: marker.chapter,
    section: marker.section,
  };
}

function renderScorePageToCanvas(
  canvas: HTMLCanvasElement,
  pageIndex: number,
  renderCtx: PageRenderContext,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  const { score, pages, runningMarkers } = renderCtx;
  const page = pages[pageIndex];
  const pageSetup = score.pageSetup;
  const margins = resolvePageMargins(pageSetup, page.physicalPageNumber);
  const marker = runningMarkers[pageIndex] ?? {
    chapter: '',
    section: '',
    isChapterOpening: false,
  };
  const metadata = buildTokenMetadata(score, pages, pageIndex, runningMarkers);

  const scale = Math.min(
    canvas.width / pageSetup.pageWidth,
    canvas.height / pageSetup.pageHeight,
  );
  const offsetX = (canvas.width - pageSetup.pageWidth * scale) / 2;
  const offsetY = (canvas.height - pageSetup.pageHeight * scale) / 2;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

  // Header
  if (pageSetup.showHeader) {
    const header = score.getHeaderForPage(
      page.physicalPageNumber,
      marker.isChapterOpening,
    ).elements[0] as TextBoxElement | RichTextBoxElement | undefined;
    if (header) {
      const headerBox = {
        x: margins.left,
        y: pageSetup.headerMargin,
        width: margins.contentWidth,
      };
      if (header.elementType === ElementType.RichTextBox) {
        drawRichTextBoxElement(
          ctx,
          header as RichTextBoxElement,
          renderCtx,
          metadata,
          headerBox,
        );
      } else if (header.elementType === ElementType.TextBox) {
        drawTextBoxElement(
          ctx,
          header as TextBoxElement,
          pageSetup,
          metadata,
          headerBox,
        );
      }
      if (
        score.shouldShowHeaderRuleForPageIndex(
          page.physicalPageNumber,
          marker.isChapterOpening,
        )
      ) {
        const ruleY =
          pageSetup.headerMargin +
          header.height +
          pageSetup.headerHorizontalRuleMarginTop;
        ctx.beginPath();
        ctx.strokeStyle = pageSetup.headerHorizontalRuleColor;
        ctx.lineWidth = pageSetup.headerHorizontalRuleThickness;
        ctx.moveTo(margins.left, ruleY);
        ctx.lineTo(margins.left + margins.contentWidth, ruleY);
        ctx.stroke();
      }
    }
  }

  // Footnote horizontal rule and body markers
  if (page.footnoteRuleTop !== null) {
    const ruleWidth =
      (margins.contentWidth * pageSetup.footnoteHorizontalRuleLength) / 100;
    const ruleLeft = pageSetup.melkiteRtl
      ? margins.contentRight - ruleWidth
      : margins.contentLeft;
    ctx.beginPath();
    ctx.strokeStyle = pageSetup.footnoteRuleColor;
    ctx.lineWidth = page.footnoteRuleThickness;
    ctx.moveTo(ruleLeft, page.footnoteRuleTop);
    ctx.lineTo(ruleLeft + ruleWidth, page.footnoteRuleTop);
    ctx.stroke();
  }

  if (page.footnotes.length > 0) {
    const markerStyle = footnoteMarkerStyle(score.paragraphStyles, 'body');
    const markerFontCss = resolveFontCss(markerStyle);
    const markerMetrics = measureFontVerticalMetrics(
      ctx,
      markerFontCss,
      markerStyle.fontSize,
    );
    ctx.save();
    ctx.font = markerFontCss;
    ctx.textBaseline = 'alphabetic';
    for (const footnote of page.footnotes) {
      const first = footnote.lines[0]?.elements[0];
      const text = footnoteBodyMarkerText(footnote.marker);
      const labelW = ctx.measureText(text).width;
      const drawX = pageSetup.melkiteRtl
        ? footnote.labelX
        : footnote.labelX - labelW;
      const drawY = (first?.y ?? footnote.top) + markerMetrics.ascent;
      drawGlyphText(
        ctx,
        text,
        drawX,
        drawY,
        markerStyle.color,
        markerStyle.strokeWidth,
        markerStyle.strokeColor,
      );
    }
    ctx.restore();
  }

  // All page lines (main score + footnotes)
  for (const line of page.allLines) {
    for (const element of line.elements) {
      drawScoreElement(ctx, element, renderCtx, metadata);
    }
  }

  // Footer
  if (pageSetup.showFooter) {
    const footer = score.getFooterForPage(
      page.physicalPageNumber,
      marker.isChapterOpening,
    ).elements[0] as TextBoxElement | RichTextBoxElement | undefined;
    if (footer) {
      const footerTop =
        pageSetup.pageHeight - pageSetup.footerMargin - footer.height;
      const footerBox = {
        x: margins.left,
        y: footerTop,
        width: margins.contentWidth,
      };
      if (footer.elementType === ElementType.RichTextBox) {
        drawRichTextBoxElement(
          ctx,
          footer as RichTextBoxElement,
          renderCtx,
          metadata,
          footerBox,
        );
      } else if (footer.elementType === ElementType.TextBox) {
        drawTextBoxElement(
          ctx,
          footer as TextBoxElement,
          pageSetup,
          metadata,
          footerBox,
        );
      }
      if (
        score.shouldShowFooterRuleOnPage(
          page.physicalPageNumber,
          marker.isChapterOpening,
        )
      ) {
        const ruleY = footerTop - pageSetup.footerHorizontalRuleMarginBottom;
        ctx.beginPath();
        ctx.strokeStyle = pageSetup.footerHorizontalRuleColor;
        ctx.lineWidth = pageSetup.footerHorizontalRuleThickness;
        ctx.moveTo(margins.left, ruleY);
        ctx.lineTo(margins.left + margins.contentWidth, ruleY);
        ctx.stroke();
      }
    }
  }
}

function drawFrameToCanvas(
  targetCanvas: HTMLCanvasElement,
  cachedPageCanvas: HTMLCanvasElement,
  activeElement: ScoreElement | null,
  renderCtx: PageRenderContext,
) {
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cachedPageCanvas, 0, 0);

  if (activeElement == null) {
    return;
  }

  const pageSetup = renderCtx.score.pageSetup;
  const rect = computeHighlightRect(activeElement, pageSetup, {
    neumeFontHeight: renderCtx.neumeFontHeight,
  });
  if (!rect) {
    return;
  }

  const scale = Math.min(
    targetCanvas.width / pageSetup.pageWidth,
    targetCanvas.height / pageSetup.pageHeight,
  );
  const offsetX = (targetCanvas.width - pageSetup.pageWidth * scale) / 2;
  const offsetY = (targetCanvas.height - pageSetup.pageHeight * scale) / 2;

  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  ctx.save();
  drawRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, 4);
  ctx.fillStyle = HIGHLIGHT_FILL;
  ctx.fill();
  ctx.strokeStyle = HIGHLIGHT_STROKE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Re-draw active element clipped inside the highlight box so glyph ink
  // remains sharp without double-drawing outside the highlight region.
  ctx.save();
  drawRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, 4);
  ctx.clip();
  drawScoreElement(ctx, activeElement, renderCtx);
  ctx.restore();
}

async function preloadPageImages(
  pages: readonly Page[],
): Promise<Map<string, HTMLImageElement>> {
  const images = new Map<string, HTMLImageElement>();
  if (typeof Image === 'undefined') {
    return images;
  }
  const uniqueSources = new Set<string>();
  for (const page of pages) {
    for (const line of page.allLines) {
      for (const element of line.elements) {
        if (element.elementType === ElementType.ImageBox) {
          const src = (element as ImageBoxElement).data;
          if (src) {
            uniqueSources.add(src);
          }
        }
      }
    }
  }

  await Promise.all(
    Array.from(uniqueSources).map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            images.set(src, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = src;
        }),
    ),
  );
  return images;
}

// ---------------------------------------------------------------------------
// WebCodecs Audio / Video Encoders & MediaRecorder Fallback
// ---------------------------------------------------------------------------

interface EncodedAudioResult {
  codec: 'aac' | 'mp3';
  sampleRate: number;
  numberOfChannels: number;
  bitrate: number;
  description?: Uint8Array;
  samples: Array<{
    data: Uint8Array;
    duration: number;
    timestampSeconds: number;
  }>;
  durationSeconds: number;
}

async function tryEncodeAacAudio(
  pcmBlocks: readonly Int16Array[],
): Promise<EncodedAudioResult | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return null;
  }

  const config: AudioEncoderConfig = {
    codec: 'mp4a.40.2',
    sampleRate: SAMPLE_RATE,
    numberOfChannels: 1,
    bitrate: AUDIO_BITRATE_BPS,
  };

  let support: AudioEncoderSupport;
  try {
    support = await AudioEncoder.isConfigSupported(config);
  } catch {
    return null;
  }
  if (!support.supported) {
    return null;
  }

  try {
    const samples: Array<{
      data: Uint8Array;
      duration: number;
      timestampSeconds: number;
    }> = [];
    let description: Uint8Array | undefined;
    let encodeError: Error | null = null;

    const encoder = new AudioEncoder({
      output: (chunk, metadata) => {
        if (!description && metadata?.decoderConfig?.description) {
          description = toUint8ArrayCopy(metadata.decoderConfig.description);
        }
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        samples.push({
          data: bytes,
          duration: AAC_SAMPLES_PER_FRAME,
          timestampSeconds: chunk.timestamp / 1_000_000,
        });
      },
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    encoder.configure(config);

    let sampleOffset = 0;
    let nextYield = performance.now() + YIELD_INTERVAL_MS;

    for (const block of pcmBlocks) {
      if (encodeError) {
        throw encodeError;
      }
      const copy = new Int16Array(block.length);
      copy.set(block);
      const audioData = new AudioData({
        format: 's16',
        sampleRate: SAMPLE_RATE,
        numberOfFrames: copy.length,
        numberOfChannels: 1,
        timestamp: Math.round((sampleOffset / SAMPLE_RATE) * 1_000_000),
        data: copy,
      });
      encoder.encode(audioData);
      audioData.close();
      sampleOffset += copy.length;

      if (performance.now() >= nextYield) {
        await yieldToEventLoop();
        nextYield = performance.now() + YIELD_INTERVAL_MS;
      }
    }

    await encoder.flush();
    encoder.close();

    if (encodeError || samples.length === 0) {
      return null;
    }

    return {
      codec: 'aac',
      sampleRate: SAMPLE_RATE,
      numberOfChannels: 1,
      bitrate: AUDIO_BITRATE_BPS,
      description: description ?? buildAudioSpecificConfig(SAMPLE_RATE, 1),
      samples,
      durationSeconds: (samples.length * AAC_SAMPLES_PER_FRAME) / SAMPLE_RATE,
    };
  } catch {
    return null;
  }
}

interface VideoEncoderCandidate {
  codecString: string;
  muxerCodec: Mp4VideoCodec;
  avcFormat?: 'avc';
}

const VIDEO_ENCODER_CANDIDATES: readonly VideoEncoderCandidate[] = [
  { codecString: 'avc1.42E01F', muxerCodec: 'avc1', avcFormat: 'avc' },
  { codecString: 'avc1.42001f', muxerCodec: 'avc1', avcFormat: 'avc' },
  { codecString: 'avc1.42E028', muxerCodec: 'avc1', avcFormat: 'avc' },
  { codecString: 'avc1.4D401F', muxerCodec: 'avc1', avcFormat: 'avc' },
  { codecString: 'avc1.64001F', muxerCodec: 'avc1', avcFormat: 'avc' },
  { codecString: 'avc1.42E01F', muxerCodec: 'avc1' },
  { codecString: 'avc1.42001f', muxerCodec: 'avc1' },
  { codecString: 'vp09.00.31.08', muxerCodec: 'vp09' },
  { codecString: 'vp09.00.10.08', muxerCodec: 'vp09' },
];

interface EncodedVideoResult {
  muxerCodec: Mp4VideoCodec;
  codecString: string;
  description?: Uint8Array;
  chunks: Array<{
    data: Uint8Array;
    timestampUs: number;
    isKeyframe: boolean;
  }>;
}

async function probeSupportedVideoEncoders(
  width: number,
  height: number,
): Promise<
  Array<{ candidate: VideoEncoderCandidate; config: VideoEncoderConfig }>
> {
  const supported: Array<{
    candidate: VideoEncoderCandidate;
    config: VideoEncoderConfig;
  }> = [];

  for (const candidate of VIDEO_ENCODER_CANDIDATES) {
    const config: VideoEncoderConfig = {
      codec: candidate.codecString,
      width,
      height,
      bitrate: VIDEO_BITRATE_BPS,
      framerate: 30,
      bitrateMode: 'variable',
      ...(candidate.avcFormat ? { avc: { format: candidate.avcFormat } } : {}),
    };
    try {
      const result = await VideoEncoder.isConfigSupported(config);
      if (result.supported) {
        supported.push({ candidate, config: result.config ?? config });
      }
    } catch {
      // Probe next candidate.
    }
  }

  return supported;
}

async function encodeVideoTrackWithWebCodecs(
  candidate: VideoEncoderCandidate,
  config: VideoEncoderConfig,
  canvas: HTMLCanvasElement,
  pageCache: Map<number, HTMLCanvasElement>,
  timeline: readonly VideoTimelineFrame[],
  renderCtx: PageRenderContext,
  onProgress?: Mp4ExportProgressCallback,
): Promise<EncodedVideoResult> {
  const chunks: Array<{
    data: Uint8Array;
    timestampUs: number;
    isKeyframe: boolean;
  }> = [];
  let description: Uint8Array | undefined;
  let encodeError: Error | null = null;

  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      if (!description && metadata?.decoderConfig?.description) {
        description = toUint8ArrayCopy(metadata.decoderConfig.description);
      }
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      chunks.push({
        data: bytes,
        timestampUs: chunk.timestamp,
        isKeyframe: chunk.type === 'key',
      });
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(config);

  const staffElements = renderCtx.score.staff.elements;
  let lastRenderedPage = -1;
  let lastRenderedElement: number | null | undefined = undefined;
  let nextYield = performance.now() + YIELD_INTERVAL_MS;

  try {
    for (let i = 0; i < timeline.length; i++) {
      if (encodeError) {
        throw encodeError;
      }
      const frame = timeline[i];
      if (
        frame.pageIndex !== lastRenderedPage ||
        frame.elementIndex !== lastRenderedElement
      ) {
        let cachedPage = pageCache.get(frame.pageIndex);
        if (!cachedPage) {
          cachedPage = document.createElement('canvas');
          cachedPage.width = canvas.width;
          cachedPage.height = canvas.height;
          renderScorePageToCanvas(cachedPage, frame.pageIndex, renderCtx);
          pageCache.set(frame.pageIndex, cachedPage);
        }
        const activeElement =
          frame.elementIndex != null
            ? (staffElements[frame.elementIndex] ?? null)
            : null;
        drawFrameToCanvas(canvas, cachedPage, activeElement, renderCtx);
        lastRenderedPage = frame.pageIndex;
        lastRenderedElement = frame.elementIndex;
      }

      const timestampUs = Math.round(frame.startTime * 1_000_000);
      const durationUs = Math.max(1, Math.round(frame.duration * 1_000_000));
      const videoFrame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: durationUs,
      });
      encoder.encode(videoFrame, { keyFrame: frame.isKeyframe });
      videoFrame.close();

      // Apply backpressure so encoder memory remains bounded on long scores.
      while (encoder.encodeQueueSize > 8 && !encodeError) {
        await yieldToEventLoop();
      }

      if (performance.now() >= nextYield) {
        onProgress?.({
          phase: 'video',
          progress: 0.25 + (0.7 * (i + 1)) / timeline.length,
        });
        await yieldToEventLoop();
        nextYield = performance.now() + YIELD_INTERVAL_MS;
      }
    }

    await encoder.flush();
    if (encodeError) {
      throw encodeError;
    }
  } finally {
    if (encoder.state !== 'closed') {
      encoder.close();
    }
  }

  return {
    muxerCodec: candidate.muxerCodec,
    codecString: candidate.codecString,
    description,
    chunks,
  };
}

async function recordMp4WithMediaRecorder(
  canvas: HTMLCanvasElement,
  pageCache: Map<number, HTMLCanvasElement>,
  timeline: readonly VideoTimelineFrame[],
  pcmBlocks: readonly Int16Array[],
  totalSamples: number,
  renderCtx: PageRenderContext,
  onProgress?: Mp4ExportProgressCallback,
): Promise<Blob> {
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];
  const mimeType = mimeCandidates.find(
    (mime) =>
      typeof MediaRecorder !== 'undefined' &&
      MediaRecorder.isTypeSupported(mime),
  );
  if (!mimeType || typeof AudioContext === 'undefined') {
    throw new Error('MP4 video encoding is not supported in this browser.');
  }

  const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
  const audioBuffer = audioCtx.createBuffer(1, totalSamples, SAMPLE_RATE);
  const channel = audioBuffer.getChannelData(0);
  let sampleCursor = 0;
  for (const block of pcmBlocks) {
    for (let i = 0; i < block.length; i++) {
      channel[sampleCursor++] = block[i] / 32768;
    }
  }

  const destination = audioCtx.createMediaStreamDestination();
  const source = audioCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(destination);

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ]);

  const recordedChunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: VIDEO_BITRATE_BPS,
    audioBitsPerSecond: AUDIO_BITRATE_BPS,
  });

  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };
    recorder.onerror = () =>
      reject(new Error('MediaRecorder MP4 encoding failed'));
    recorder.onstop = () => {
      resolve(new Blob(recordedChunks, { type: 'video/mp4' }));
    };
  });

  const staffElements = renderCtx.score.staff.elements;
  const totalDurationSec = totalSamples / SAMPLE_RATE;

  const drawFrameAt = (frame: VideoTimelineFrame) => {
    let cachedPage = pageCache.get(frame.pageIndex);
    if (!cachedPage) {
      cachedPage = document.createElement('canvas');
      cachedPage.width = canvas.width;
      cachedPage.height = canvas.height;
      renderScorePageToCanvas(cachedPage, frame.pageIndex, renderCtx);
      pageCache.set(frame.pageIndex, cachedPage);
    }
    const activeElement =
      frame.elementIndex != null
        ? (staffElements[frame.elementIndex] ?? null)
        : null;
    drawFrameToCanvas(canvas, cachedPage, activeElement, renderCtx);
  };

  drawFrameAt(timeline[0]);
  recorder.start(250);
  source.start();

  const startMs = performance.now();
  let frameIndex = 0;

  await new Promise<void>((resolve) => {
    const step = () => {
      const elapsedSec = (performance.now() - startMs) / 1000;
      while (
        frameIndex + 1 < timeline.length &&
        timeline[frameIndex + 1].startTime <= elapsedSec
      ) {
        frameIndex++;
        drawFrameAt(timeline[frameIndex]);
      }
      onProgress?.({
        phase: 'video',
        progress: Math.min(0.95, 0.25 + (0.7 * elapsedSec) / totalDurationSec),
      });
      if (elapsedSec >= totalDurationSec) {
        resolve();
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  source.stop();
  recorder.stop();
  const blob = await finished;
  await audioCtx.close();
  return blob;
}

// ---------------------------------------------------------------------------
// Public MP4 Exporter
// ---------------------------------------------------------------------------

async function createPageRenderContext(
  ctx: CanvasRenderingContext2D,
  score: Score,
  pages: readonly Page[],
): Promise<PageRenderContext> {
  return {
    score,
    pages,
    runningMarkers: resolveRunningMarkerPageMetadata([...pages]),
    images: await preloadPageImages(pages),
    ...measureNeumeMetrics(ctx, score.pageSetup),
  };
}

// Draws every page as a picture, sharp enough to print, and puts them in a
// PDF. Used where the browser cannot hand over a PDF file itself.
export async function exportPagesAsPdf(
  score: Score,
  pages: readonly Page[],
): Promise<Blob> {
  await document.fonts.ready;
  const { pageWidth, pageHeight } = score.pageSetup;
  // Page sizes are in CSS pixels, 96 to the inch.
  const scale = PDF_PIXELS_PER_INCH / 96;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(pageWidth * scale);
  canvas.height = Math.round(pageHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }
  const renderCtx = await createPageRenderContext(ctx, score, pages);
  const images: PdfPageImage[] = [];
  for (let index = 0; index < pages.length; index++) {
    renderScorePageToCanvas(canvas, index, renderCtx);
    const jpeg = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    );
    if (!jpeg) {
      throw new Error('Could not draw the page.');
    }
    images.push({
      jpeg: new Uint8Array(await jpeg.arrayBuffer()),
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    });
  }
  return createImagePdf(images, pageWidth * 0.75, pageHeight * 0.75);
}

export async function exportMp4(
  score: Score,
  pages: readonly Page[],
  events: readonly PlaybackSequenceEvent[],
  options: Mp4AudioMix,
  onProgress?: Mp4ExportProgressCallback,
): Promise<Blob> {
  if (!events.length) {
    throw new RangeError('There are no playback events to export.');
  }
  if (!pages.length) {
    throw new RangeError('There are no score pages to export.');
  }
  if (typeof document === 'undefined') {
    throw new Error('MP4 export requires a browser canvas environment.');
  }

  if (document.fonts) {
    await document.fonts.ready;
  }

  // Phase 1: Synthesize PCM audio and encode AAC-LC (preferred) or MP3 fallback.
  onProgress?.({ phase: 'audio', progress: 0 });
  const pcmBlocks: Int16Array[] = [];
  let totalSamples = 0;
  let nextYield = performance.now() + YIELD_INTERVAL_MS;

  for (const block of renderSamples(events, options)) {
    pcmBlocks.push(block);
    totalSamples += block.length;
    if (performance.now() >= nextYield) {
      await yieldToEventLoop();
      nextYield = performance.now() + YIELD_INTERVAL_MS;
    }
  }

  if (totalSamples === 0) {
    throw new RangeError('Audio synthesis produced no samples.');
  }

  onProgress?.({ phase: 'audio', progress: 0.12 });

  const canUseWebCodecsVideo =
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  let encodedAudio: EncodedAudioResult | null = null;
  if (canUseWebCodecsVideo) {
    encodedAudio = await tryEncodeAacAudio(pcmBlocks);
    if (!encodedAudio) {
      const mp3 = await encodeMp3AudioTrack(
        pcmBlocks,
        SAMPLE_RATE,
        AUDIO_BITRATE_KBPS,
      );
      let accumulated = 0;
      const samples = mp3.frames.map((frame) => {
        const timestampSeconds = accumulated / frame.sampleRate;
        accumulated += frame.sampleCount;
        return {
          data: frame.data,
          duration: frame.sampleCount,
          timestampSeconds,
        };
      });
      encodedAudio = {
        codec: 'mp3',
        sampleRate: SAMPLE_RATE,
        numberOfChannels: 1,
        bitrate: AUDIO_BITRATE_BPS,
        samples,
        durationSeconds: accumulated / SAMPLE_RATE,
      };
    }
  }

  const audioDurationSec = encodedAudio
    ? encodedAudio.durationSeconds
    : totalSamples / SAMPLE_RATE;

  onProgress?.({ phase: 'video', progress: 0.25 });

  // Prepare canvas, font metrics, running markers, images, and frame timeline.
  const dimensions = computeVideoDimensions(
    score.pageSetup.pageWidth,
    score.pageSetup.pageHeight,
  );
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  const renderCtx = await createPageRenderContext(ctx, score, pages);

  const timeline = buildVideoFrameTimeline(score, pages, events, {
    totalDuration: audioDurationSec,
  });
  const pageCache = new Map<number, HTMLCanvasElement>();

  // Phase 2: Encode video frames using WebCodecs (H.264 -> VP9), or fall back
  // to MediaRecorder when WebCodecs VideoEncoder is unavailable.
  if (!canUseWebCodecsVideo) {
    const blob = await recordMp4WithMediaRecorder(
      canvas,
      pageCache,
      timeline,
      pcmBlocks,
      totalSamples,
      renderCtx,
      onProgress,
    );
    onProgress?.({ phase: 'muxing', progress: 1 });
    return blob;
  }

  const supportedCandidates = await probeSupportedVideoEncoders(
    dimensions.width,
    dimensions.height,
  );

  let encodedVideo: EncodedVideoResult | null = null;
  let lastEncoderError: unknown = null;

  for (const { candidate, config } of supportedCandidates) {
    try {
      encodedVideo = await encodeVideoTrackWithWebCodecs(
        candidate,
        config,
        canvas,
        pageCache,
        timeline,
        renderCtx,
        onProgress,
      );
      if (encodedVideo.chunks.length > 0) {
        break;
      }
      encodedVideo = null;
    } catch (error) {
      lastEncoderError = error;
      encodedVideo = null;
    }
  }

  if (!encodedVideo) {
    if (
      typeof MediaRecorder !== 'undefined' &&
      MediaRecorder.isTypeSupported('video/mp4')
    ) {
      const blob = await recordMp4WithMediaRecorder(
        canvas,
        pageCache,
        timeline,
        pcmBlocks,
        totalSamples,
        renderCtx,
        onProgress,
      );
      onProgress?.({ phase: 'muxing', progress: 1 });
      return blob;
    }
    throw lastEncoderError instanceof Error
      ? lastEncoderError
      : new Error('MP4 video encoding is not supported in this browser.');
  }

  // Phase 3: Mux video + audio tracks into an ISO BMFF MP4 container.
  onProgress?.({ phase: 'muxing', progress: 0.95 });

  const vp9Info =
    encodedVideo.muxerCodec === 'vp09'
      ? parseVp9CodecString(encodedVideo.codecString)
      : undefined;

  const muxer = new Mp4Muxer({
    video: {
      codec: encodedVideo.muxerCodec,
      width: dimensions.width,
      height: dimensions.height,
      timescale: VIDEO_TIMESCALE,
      description: encodedVideo.description,
      vp9Profile: vp9Info?.profile,
      vp9Level: vp9Info?.level,
      vp9BitDepth: vp9Info?.bitDepth,
    },
    audio: encodedAudio
      ? {
          codec: encodedAudio.codec,
          sampleRate: encodedAudio.sampleRate,
          numberOfChannels: encodedAudio.numberOfChannels,
          bitrate: encodedAudio.bitrate,
          description: encodedAudio.description,
        }
      : undefined,
  });

  const videoTimestampsUs = encodedVideo.chunks.map((c) => c.timestampUs);
  const videoDurations = computeSampleTicks(
    videoTimestampsUs,
    audioDurationSec,
    VIDEO_TIMESCALE,
  );
  for (let i = 0; i < encodedVideo.chunks.length; i++) {
    const chunk = encodedVideo.chunks[i];
    muxer.addVideoSample({
      data: chunk.data,
      duration: videoDurations[i],
      isKeyframe: chunk.isKeyframe,
      timestampSeconds: chunk.timestampUs / 1_000_000,
    });
  }

  if (encodedAudio) {
    for (const sample of encodedAudio.samples) {
      muxer.addAudioSample({
        data: sample.data,
        duration: sample.duration,
        isKeyframe: true,
        timestampSeconds: sample.timestampSeconds,
      });
    }
  }

  const mp4Bytes = muxer.finalize();
  onProgress?.({ phase: 'muxing', progress: 1 });
  return new Blob([mp4Bytes], { type: 'video/mp4' });
}
