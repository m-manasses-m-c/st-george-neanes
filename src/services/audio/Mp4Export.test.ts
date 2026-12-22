import { describe, expect, it } from 'vitest';

import {
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  TempoElement,
  TextBoxElement,
} from '@/models/Element';
import { ModeSign, QuantitativeNeume } from '@/models/Neumes';
import { Line, Page } from '@/models/Page';
import { PageSetup } from '@/models/PageSetup';
import { Score } from '@/models/Score';
import { Unit } from '@/utils/Unit';

import { renderSamples } from './Mp3Export';
import {
  buildVideoFrameTimeline,
  computeHighlightRect,
  computeSampleTicks,
  computeVideoDimensions,
  encodeMp3AudioTrack,
  exportMp4,
  getTextForNeume,
} from './Mp4Export';
import { Mp4Muxer } from './Mp4Muxer';
import {
  createPlaybackOptions,
  type PlaybackSequenceEvent,
  PlaybackService,
} from './PlaybackService';

const playbackOptions = createPlaybackOptions();

function buildMultiPageScore() {
  const score = new Score();
  const modeKey = new ModeKeyElement();
  const note1 = new NoteElement();
  note1.quantitativeNeume = QuantitativeNeume.Ison;
  note1.x = 100;
  note1.y = 200;
  note1.neumeWidth = 30;
  note1.page = 1;

  // Compound quantitative neume that produces two consecutive PlaybackSequenceEvents
  // sharing the same elementIndex.
  const compound = new NoteElement();
  compound.quantitativeNeume = QuantitativeNeume.RunningElaphron;
  compound.x = 160;
  compound.y = 200;
  compound.neumeWidth = 34;
  compound.page = 1;

  const notePage2 = new NoteElement();
  notePage2.quantitativeNeume = QuantitativeNeume.Oligon;
  notePage2.x = 100;
  notePage2.y = 180;
  notePage2.neumeWidth = 28;
  notePage2.page = 2;

  const notePage2Last = new NoteElement();
  notePage2Last.quantitativeNeume = QuantitativeNeume.Apostrophos;
  notePage2Last.x = 150;
  notePage2Last.y = 180;
  notePage2Last.neumeWidth = 26;
  notePage2Last.page = 2;

  score.staff.elements = [modeKey, note1, compound, notePage2, notePage2Last];
  score.staff.elements.forEach((el, index) => {
    el.index = index;
  });

  const page1 = new Page();
  page1.physicalPageNumber = 1;
  const line1 = new Line();
  line1.elements = [modeKey, note1, compound];
  page1.lines = [line1];

  const page2 = new Page();
  page2.physicalPageNumber = 2;
  const line2 = new Line();
  line2.elements = [notePage2, notePage2Last];
  page2.lines = [line2];

  return { score, pages: [page1, page2] };
}

describe('getTextForNeume', () => {
  it('draws stylistic variants through their own code points', () => {
    const codePoint = (neume: ModeSign) =>
      getTextForNeume(neume).codePointAt(0);

    expect(codePoint(ModeSign.AlphaWithDeltaHat)).toBe(0xf003);
    expect(codePoint(ModeSign.DeltaWithDeltaHat)).toBe(0xf004);
    expect(getTextForNeume(ModeSign.AlphaWithHypsili)).not.toBe(
      getTextForNeume(ModeSign.AlphaWithDeltaHat),
    );
  });
});

describe('computeVideoDimensions', () => {
  it('produces aspect-matched even HD dimensions within H.264/VP9 Level 3.1 limits', () => {
    const cases = [
      { name: 'Letter', w: Unit.fromInch(8.5), h: Unit.fromInch(11) },
      { name: 'A4', w: Unit.fromMm(210), h: Unit.fromMm(297) },
      { name: 'Landscape Letter', w: Unit.fromInch(11), h: Unit.fromInch(8.5) },
      { name: 'HD 16:9', w: 1280, h: 720 },
      { name: 'Narrow tall', w: 400, h: 1200 },
    ];

    for (const c of cases) {
      const dims = computeVideoDimensions(c.w, c.h);
      expect(dims.width % 2, c.name).toBe(0);
      expect(dims.height % 2, c.name).toBe(0);
      expect(dims.width, c.name).toBeGreaterThanOrEqual(2);
      expect(dims.height, c.name).toBeGreaterThanOrEqual(2);
      expect(Math.max(dims.width, dims.height), c.name).toBeLessThanOrEqual(
        1280,
      );
      const macroblocks =
        Math.ceil(dims.width / 16) * Math.ceil(dims.height / 16);
      expect(macroblocks, c.name).toBeLessThanOrEqual(3600);

      const expectedRatio = c.w / c.h;
      const actualRatio = dims.width / dims.height;
      expect(
        Math.abs(actualRatio - expectedRatio) / expectedRatio,
        c.name,
      ).toBeLessThan(0.015);
    }

    expect(computeVideoDimensions(1280, 720)).toEqual({
      width: 1280,
      height: 720,
    });
  });
});

describe('buildVideoFrameTimeline', () => {
  it('follows multi-page playback, merges compound note atoms, and sets keyframes on page turns', () => {
    const { score, pages } = buildMultiPageScore();
    const events = new PlaybackService().computePlaybackSequence(
      score.staff.elements,
      playbackOptions,
      false,
    );

    // 1 (Ison) + 2 (RunningElaphron) + 1 (Oligon) + 1 (Apostrophos) = 5 events
    expect(events).toHaveLength(5);
    expect(events[1].elementIndex).toBe(2);
    expect(events[2].elementIndex).toBe(2);

    const timeline = buildVideoFrameTimeline(score, pages, events);
    expect(timeline.length).toBeGreaterThan(0);

    // Contiguous timeline starting at 0
    expect(timeline[0].startTime).toBe(0);
    expect(timeline[0].isKeyframe).toBe(true);
    expect(timeline[0].pageIndex).toBe(0);
    expect(timeline[0].elementIndex).toBe(1);

    for (let i = 1; i < timeline.length; i++) {
      const prev = timeline[i - 1];
      const curr = timeline[i];
      expect(prev.duration).toBeGreaterThan(0);
      expect(curr.startTime).toBeCloseTo(prev.startTime + prev.duration, 6);
    }

    // Compound note (elementIndex 2) occupies a merged span across both of its events
    const compoundStart = events[1].absoluteTime;
    const compoundEnd = events[2].absoluteTime + events[2].duration;
    const compoundFrames = timeline.filter((f) => f.elementIndex === 2);
    expect(compoundFrames.length).toBeGreaterThanOrEqual(1);
    expect(compoundFrames[0].startTime).toBeCloseTo(compoundStart, 6);
    const compoundLast = compoundFrames[compoundFrames.length - 1];
    expect(compoundLast.startTime + compoundLast.duration).toBeCloseTo(
      compoundEnd,
      6,
    );

    // Page turn to page 2 occurs at events[3].absoluteTime and forces a keyframe
    const firstPage2Frame = timeline.find((f) => f.pageIndex === 1);
    expect(firstPage2Frame).toBeDefined();
    expect(firstPage2Frame!.elementIndex).toBe(3);
    expect(firstPage2Frame!.startTime).toBeCloseTo(events[3].absoluteTime, 6);
    expect(firstPage2Frame!.isKeyframe).toBe(true);

    // Release tail clears highlight on the final page
    const lastFrame = timeline[timeline.length - 1];
    expect(lastFrame.pageIndex).toBe(1);
    expect(lastFrame.elementIndex).toBeNull();
    const lastEventEnd =
      events[events.length - 1].absoluteTime +
      events[events.length - 1].duration;
    expect(lastFrame.startTime + lastFrame.duration).toBeGreaterThan(
      lastEventEnd,
    );
  });

  it('subdivides long holds and inserts periodic keyframes', () => {
    const { score, pages } = buildMultiPageScore();
    const longEvent: PlaybackSequenceEvent = {
      type: 'note',
      frequency: 261.63,
      isonFrequency: 0,
      elementIndex: 1,
      duration: 5.0,
      bpm: 60,
      absoluteTime: 0,
      transportTime: 0,
    };

    const timeline = buildVideoFrameTimeline(score, pages, [longEvent], {
      maxFrameDuration: 0.5,
      keyframeInterval: 2.0,
    });

    const noteFrames = timeline.filter((f) => f.elementIndex === 1);
    expect(noteFrames).toHaveLength(10);
    for (const frame of noteFrames) {
      expect(frame.duration).toBeLessThanOrEqual(0.5 + 1e-6);
    }
    const keyframes = noteFrames.filter((f) => f.isKeyframe);
    expect(keyframes.length).toBeGreaterThanOrEqual(3);
  });

  it('inserts unhighlighted frames for leading and inter-event gaps without flipping pages', () => {
    const { score, pages } = buildMultiPageScore();
    const gappedEvents: PlaybackSequenceEvent[] = [
      {
        type: 'note',
        frequency: 261.63,
        isonFrequency: 0,
        elementIndex: 1,
        duration: 0.4,
        bpm: 120,
        absoluteTime: 0.25,
        transportTime: 0.25,
      },
      {
        type: 'note',
        frequency: 293.66,
        isonFrequency: 0,
        elementIndex: 3,
        duration: 0.4,
        bpm: 120,
        absoluteTime: 1.0,
        transportTime: 1.0,
      },
    ];

    const timeline = buildVideoFrameTimeline(score, pages, gappedEvents);
    expect(timeline[0].startTime).toBe(0);
    expect(timeline[0].duration).toBeCloseTo(0.25, 6);
    expect(timeline[0].elementIndex).toBeNull();
    expect(timeline[0].pageIndex).toBe(0);

    const midGap = timeline.find(
      (f) =>
        f.startTime >= 0.6 && f.startTime < 0.99 && f.elementIndex === null,
    );
    expect(midGap).toBeDefined();
    expect(midGap!.pageIndex).toBe(0);

    const page2Frame = timeline.find((f) => f.pageIndex === 1);
    expect(page2Frame).toBeDefined();
    expect(page2Frame!.startTime).toBeCloseTo(1.0, 6);
    expect(page2Frame!.isKeyframe).toBe(true);
  });
});

describe('computeHighlightRect', () => {
  it('computes LTR and Melkite RTL highlight boxes accurately', () => {
    const setup = new PageSetup();
    setup.pageWidth = 800;
    setup.neumeDefaultFontSize = 20;

    const note = new NoteElement();
    note.x = 120;
    note.y = 240;
    note.neumeWidth = 36;

    const ltrRect = computeHighlightRect(note, setup, { neumeFontHeight: 28 });
    expect(ltrRect).not.toBeNull();
    expect(ltrRect!.x).toBeLessThan(120);
    expect(ltrRect!.x + ltrRect!.width).toBeGreaterThan(156);
    expect(ltrRect!.y).toBeLessThan(240);
    expect(ltrRect!.height).toBeGreaterThan(28);

    setup.melkiteRtl = true;
    const rtlRect = computeHighlightRect(note, setup, { neumeFontHeight: 28 });
    expect(rtlRect).not.toBeNull();
    // Mirrored box starts at pageWidth - x - neumeWidth = 800 - 120 - 36 = 644
    expect(rtlRect!.x + rtlRect!.width / 2).toBeCloseTo(644 + 18, 5);

    setup.melkiteRtl = false;
    const martyria = new MartyriaElement();
    martyria.x = 200;
    martyria.y = 300;
    martyria.neumeWidth = 24;
    martyria.verticalOffset = 5;
    const martyriaRect = computeHighlightRect(martyria, setup, {
      neumeFontHeight: 28,
    });
    expect(martyriaRect).not.toBeNull();
    expect(martyriaRect!.y).toBeCloseTo(
      300 + setup.martyriaVerticalOffset + 5 - 3,
      5,
    );

    const tempo = new TempoElement();
    tempo.x = 50;
    tempo.y = 100;
    tempo.neumeWidth = 20;
    expect(
      computeHighlightRect(tempo, setup, { neumeFontHeight: 28 }),
    ).not.toBeNull();

    const textBox = new TextBoxElement();
    expect(
      computeHighlightRect(textBox, setup, { neumeFontHeight: 28 }),
    ).toBeNull();
  });
});

describe('computeSampleTicks', () => {
  it('preserves exact total duration without cumulative rounding drift', () => {
    const timestampsUs = [0, 333333, 666667, 1000000, 1333333, 1666667];
    const totalDurationSec = 2.0;
    const timescale = 90000;
    const ticks = computeSampleTicks(timestampsUs, totalDurationSec, timescale);

    expect(ticks).toHaveLength(timestampsUs.length);
    for (const tick of ticks) {
      expect(tick).toBeGreaterThanOrEqual(1);
    }
    expect(ticks.reduce((a, b) => a + b, 0)).toBe(
      Math.round(totalDurationSec * timescale),
    );
  });
});

describe('encodeMp3AudioTrack and muxer integration', () => {
  it('encodes real score PCM into MP3 frames and muxes cleanly with timeline video frames', async () => {
    const { score, pages } = buildMultiPageScore();
    const events = new PlaybackService().computePlaybackSequence(
      score.staff.elements,
      playbackOptions,
      false,
    );
    const pcmBlocks = [...renderSamples(events, playbackOptions)];
    const { frames, totalSamples } = await encodeMp3AudioTrack(pcmBlocks);

    expect(totalSamples).toBeGreaterThan(0);
    expect(frames.length).toBeGreaterThan(0);
    const audioDurationSec =
      frames.reduce((acc, f) => acc + f.sampleCount, 0) / 44100;
    const timeline = buildVideoFrameTimeline(score, pages, events, {
      totalDuration: audioDurationSec,
    });

    const muxer = new Mp4Muxer({
      video: { codec: 'vp09', width: 832, height: 1076, timescale: 90000 },
      audio: {
        codec: 'mp3',
        sampleRate: 44100,
        numberOfChannels: 1,
        bitrate: 128000,
      },
    });

    const timestampsUs = timeline.map((f) =>
      Math.round(f.startTime * 1_000_000),
    );
    const videoTicks = computeSampleTicks(
      timestampsUs,
      audioDurationSec,
      90000,
    );
    for (let i = 0; i < timeline.length; i++) {
      muxer.addVideoSample({
        data: new Uint8Array([0x82, i & 0xff, 0x01, 0x02]),
        duration: videoTicks[i],
        isKeyframe: timeline[i].isKeyframe,
        timestampSeconds: timeline[i].startTime,
      });
    }

    let sampleOffset = 0;
    for (const frame of frames) {
      muxer.addAudioSample({
        data: frame.data,
        duration: frame.sampleCount,
        isKeyframe: true,
        timestampSeconds: sampleOffset / frame.sampleRate,
      });
      sampleOffset += frame.sampleCount;
    }

    const mp4 = muxer.finalize();
    expect(mp4.byteLength).toBeGreaterThan(
      frames.reduce((acc, f) => acc + f.data.byteLength, 0),
    );
    expect(String.fromCharCode(mp4[4], mp4[5], mp4[6], mp4[7])).toBe('ftyp');
  });

  it('rejects empty events or empty pages cleanly', async () => {
    const { score, pages } = buildMultiPageScore();
    await expect(exportMp4(score, pages, [], playbackOptions)).rejects.toThrow(
      RangeError,
    );

    const events = new PlaybackService().computePlaybackSequence(
      score.staff.elements,
      playbackOptions,
      false,
    );
    await expect(exportMp4(score, [], events, playbackOptions)).rejects.toThrow(
      RangeError,
    );
  });
});
