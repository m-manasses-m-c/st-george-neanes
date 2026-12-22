import { describe, expect, it } from 'vitest';

import { ModeKeyElement, NoteElement, TextBoxElement } from '@/models/Element';
import { QuantitativeNeume } from '@/models/Neumes';

import { exportMp3, renderSamples } from './Mp3Export';
import {
  createPlaybackOptions,
  type PlaybackSequenceEvent,
  PlaybackService,
} from './PlaybackService';
import { prepareSample, type SampleSet } from './Samples';

const options = createPlaybackOptions();

function unit() {
  const title = new TextBoxElement();
  title.runningMarkerRole = 'section';
  const note = new NoteElement();
  note.quantitativeNeume = QuantitativeNeume.Ison;
  return [title, new ModeKeyElement(), note];
}

describe('full score MP3', () => {
  it('encodes both units as complete 128 kbps MPEG-1 Layer III frames', async () => {
    const events = new PlaybackService().computePlaybackSequence(
      [...unit(), ...unit()],
      options,
      false,
    );
    expect(events).toHaveLength(2);
    const file = await exportMp3(events, options);
    expect(file.type).toBe('audio/mpeg');
    const bytes = new Uint8Array(await file.arrayBuffer());
    let offset = 0;
    let frames = 0;
    while (offset < bytes.length) {
      expect(bytes[offset]).toBe(0xff);
      expect(bytes[offset + 1] & 0xfe).toBe(0xfa);
      expect(bytes[offset + 2] & 0xfc).toBe(0x90);
      offset +=
        Math.floor((144 * 128000) / 44100) + ((bytes[offset + 2] >> 1) & 1);
      frames++;
    }
    expect(offset).toBe(bytes.length);
    const duration = events[1].absoluteTime + events[1].duration;
    expect((frames * 1152) / 44100).toBeGreaterThanOrEqual(duration);
    expect((frames * 1152) / 44100).toBeLessThan(duration + 0.2);
  });

  const note: PlaybackSequenceEvent = {
    type: 'note',
    frequency: 220,
    isonFrequency: 0,
    elementIndex: 0,
    duration: 0.5,
    bpm: 120,
    absoluteTime: 0,
    transportTime: 0,
  };

  it('respects the active mix, unison, and sustained ison through rests', () => {
    const mix = createPlaybackOptions({ mode: 'ison' });
    const rest: PlaybackSequenceEvent = {
      ...note,
      type: 'rest',
      absoluteTime: 0.5,
    };
    const muted = [...renderSamples([note], mix)];
    expect(muted.every((block) => block.every((x) => x === 0))).toBe(true);
    for (const isonFrequency of [-1, 165]) {
      const blocks = [
        ...renderSamples([{ ...note, isonFrequency }, rest], mix),
      ];
      expect(blocks[30].some((x) => x !== 0)).toBe(true);
    }
    const melody = [...renderSamples([note, rest], options)];
    expect(melody[1].some((x) => x !== 0)).toBe(true);
    expect(melody[30].every((x) => x === 0)).toBe(true);
  });

  it('uses elapsed seconds for rhythm clicks and beats after a tempo change', () => {
    const blocks = [
      ...renderSamples(
        [
          note,
          {
            ...note,
            type: 'click',
            absoluteTime: 0.5,
            transportTime: 1,
            duration: 1.5,
            bpm: 60,
          },
        ],
        options,
      ),
    ];
    expect(blocks[19].some((x) => x !== 0)).toBe(true);
    expect(blocks[38].every((x) => x === 0)).toBe(true);
    expect(blocks[57].some((x) => x !== 0)).toBe(true);
  });

  function tone(frequency: number) {
    return Float32Array.from({ length: 3 * 44100 }, (_, i) =>
      Math.sin((2 * Math.PI * frequency * i) / 44100),
    );
  }

  function toneSet(sustained: boolean): SampleSet {
    const samples = [110, 130.81, 155.56, 185, 220, 261.63].map((frequency) =>
      prepareSample([tone(frequency)], frequency, sustained),
    );
    return { attack: 0.01, release: 0.05, sustained, samples };
  }

  function measure(blocks: Int16Array[], from: number, to: number) {
    const data = blocks.flatMap((block) => Array.from(block));
    const part = data.slice(from * 44100, to * 44100).map((x) => x / 32767);
    const level = Math.sqrt(part.reduce((a, x) => a + x * x, 0) / part.length);
    // Interpolated upward zero crossings give the pitch.
    const crossings: number[] = [];
    for (let i = 1; i < part.length; i++) {
      if (part[i - 1] < 0 && part[i] >= 0) {
        crossings.push(i - part[i] / (part[i] - part[i - 1]));
      }
    }
    const frequency =
      ((crossings.length - 1) * 44100) / (crossings.at(-1)! - crossings[0]);
    return { level, frequency };
  }

  const mix = { mode: 'both', volumeMelody: 0, volumeIson: 0 } as const;

  it('plays recordings at the exact pitch of the chant', () => {
    const samples = toneSet(true);
    // One moria apart, and halfway between two recordings.
    for (const frequency of [196, 196 * 2 ** (1 / 72), 240]) {
      const blocks = [
        ...renderSamples([{ ...note, frequency, duration: 1 }], {
          ...mix,
          samples,
        }),
      ];
      const heard = measure(blocks, 0.1, 0.9);
      expect(1200 * Math.log2(heard.frequency / frequency)).toBeCloseTo(0, 1);
    }
  });

  it('holds a sustained ison past the end of the recording without a dip', () => {
    const blocks = [
      ...renderSamples([{ ...note, isonFrequency: 146.83, duration: 12 }], {
        ...mix,
        mode: 'ison',
        samples: toneSet(true),
      }),
    ];
    const levels = Array.from(
      { length: 50 },
      (_, i) => measure(blocks, 0.5 + i * 0.2, 0.7 + i * 0.2).level,
    );
    expect(Math.max(...levels) / Math.min(...levels)).toBeLessThan(1.05);
    expect(measure(blocks, 0.5, 11.5).frequency).toBeCloseTo(146.83, 1);
  });

  it('strikes a long ison again on instruments that die away', () => {
    const phrase = Array.from({ length: 6 }, (_, i) => ({
      ...note,
      isonFrequency: 146.83,
      duration: 1,
      absoluteTime: i,
      transportTime: i,
    }));
    const render = (events: PlaybackSequenceEvent[]) => [
      ...renderSamples(events, {
        ...mix,
        mode: 'ison',
        samples: toneSet(false),
      }),
    ];
    expect(measure(render(phrase), 4.5, 5.5).level).toBeGreaterThan(0.05);
    const held = [{ ...phrase[0], duration: 6 }];
    expect(measure(render(held), 4.5, 5.5).level).toBe(0);
  });

  it('releases a recorded melody note after it ends', () => {
    const rest: PlaybackSequenceEvent = {
      ...note,
      type: 'rest',
      absoluteTime: 0.5,
      transportTime: 0.5,
      duration: 1,
    };
    const blocks = [
      ...renderSamples([note, rest], { ...mix, samples: toneSet(true) }),
    ];
    expect(measure(blocks, 0.1, 0.4).level).toBeGreaterThan(0.03);
    expect(measure(blocks, 1, 1.4).level).toBe(0);
  });

  it('encodes recorded instruments as MP3', async () => {
    const file = await exportMp3([note], { ...mix, samples: toneSet(true) });
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect(file.type).toBe('audio/mpeg');
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1] & 0xfe).toBe(0xfa);
  });
});
