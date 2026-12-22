import { describe, expect, it } from 'vitest';

import { ModeKeyElement, NoteElement, TextBoxElement } from '@/models/Element';
import { QuantitativeNeume } from '@/models/Neumes';

import { PLAYBACK_INSTRUMENTS, type PlaybackInstrument } from './Instruments';
import { exportMp3, MP3_SAMPLE_RATE, renderSamples } from './Mp3Export';
import {
  createPlaybackOptions,
  type PlaybackSequenceEvent,
  PlaybackService,
} from './PlaybackService';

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

  it('exports MP3_SAMPLE_RATE and keeps default output identical when instrument is omitted', () => {
    expect(MP3_SAMPLE_RATE).toBe(44100);
    const phrase: PlaybackSequenceEvent[] = [
      { ...note, isonFrequency: 146.83 },
      {
        ...note,
        frequency: 246.94,
        isonFrequency: 146.83,
        absoluteTime: 0.5,
        transportTime: 0.5,
      },
    ];
    const withoutInstrument = [
      ...renderSamples(phrase, {
        mode: 'both',
        volumeMelody: 0,
        volumeIson: -4,
      }),
    ];
    const explicitDefault = [
      ...renderSamples(phrase, {
        mode: 'both',
        volumeMelody: 0,
        volumeIson: -4,
        instrument: 'default',
      }),
    ];
    expect(withoutInstrument.length).toBe(explicitDefault.length);
    for (let i = 0; i < withoutInstrument.length; i++) {
      expect(Array.from(withoutInstrument[i])).toEqual(
        Array.from(explicitDefault[i]),
      );
    }
  });

  it('renders distinct, well-leveled PCM audio for every instrument', () => {
    const phrase: PlaybackSequenceEvent[] = [
      {
        type: 'note',
        frequency: 196,
        isonFrequency: 146.83,
        elementIndex: 0,
        duration: 0.6,
        bpm: 100,
        absoluteTime: 0,
        transportTime: 0,
      },
      {
        type: 'note',
        frequency: 220,
        isonFrequency: 146.83,
        elementIndex: 1,
        duration: 0.6,
        bpm: 100,
        absoluteTime: 0.6,
        transportTime: 0.6,
      },
    ];

    const signatures = new Map<PlaybackInstrument, Int16Array>();

    for (const instrument of PLAYBACK_INSTRUMENTS) {
      const blocks = [
        ...renderSamples(phrase, createPlaybackOptions({ instrument })),
      ];
      expect(blocks.length).toBeGreaterThan(40);

      let sumSquares = 0;
      let sampleCount = 0;
      let peak = 0;
      let clipped = 0;

      for (const block of blocks) {
        for (let i = 0; i < block.length; i++) {
          const sample = block[i];
          const abs = Math.abs(sample);
          if (abs > peak) {
            peak = abs;
          }
          if (abs >= 32767) {
            clipped++;
          }
          sumSquares += (sample / 32767) ** 2;
          sampleCount++;
        }
      }

      const rms = Math.sqrt(sumSquares / sampleCount);
      expect(peak, `${instrument} peak`).toBeGreaterThan(2500);
      expect(rms, `${instrument} rms`).toBeGreaterThan(0.03);
      expect(rms, `${instrument} rms`).toBeLessThan(0.65);
      expect(
        clipped / sampleCount,
        `${instrument} clipping ratio`,
      ).toBeLessThan(0.005);

      signatures.set(instrument, blocks[12]);
    }

    // Verify every pair of instruments produces measurably different waveforms.
    for (let i = 0; i < PLAYBACK_INSTRUMENTS.length; i++) {
      for (let j = i + 1; j < PLAYBACK_INSTRUMENTS.length; j++) {
        const a = signatures.get(PLAYBACK_INSTRUMENTS[i])!;
        const b = signatures.get(PLAYBACK_INSTRUMENTS[j])!;
        let diff = 0;
        for (let k = 0; k < a.length; k++) {
          diff += Math.abs(a[k] - b[k]);
        }
        expect(
          diff / a.length,
          `${PLAYBACK_INSTRUMENTS[i]} vs ${PLAYBACK_INSTRUMENTS[j]}`,
        ).toBeGreaterThan(50);
      }
    }
  });

  it('sustains ison through rests and respects melody/ison track modes for all instruments', () => {
    const rest: PlaybackSequenceEvent = {
      ...note,
      type: 'rest',
      absoluteTime: 0.5,
      transportTime: 0.5,
      duration: 0.6,
    };

    for (const instrument of PLAYBACK_INSTRUMENTS) {
      const isonOnly = createPlaybackOptions({ mode: 'ison', instrument });
      const silent = [...renderSamples([note], isonOnly)];
      expect(
        silent.every((block) => block.every((x) => x === 0)),
        `${instrument} silent ison`,
      ).toBe(true);

      const sustained = [
        ...renderSamples([{ ...note, isonFrequency: 146.83 }, rest], isonOnly),
      ];
      // Block 30 is ~0.78s, well into the rest after the melody note ends.
      expect(
        sustained[30].some((x) => Math.abs(x) > 100),
        `${instrument} sustained ison`,
      ).toBe(true);

      const melodyOnly = createPlaybackOptions({ mode: 'melody', instrument });
      const melodyBlocks = [
        ...renderSamples(
          [{ ...note, isonFrequency: 146.83 }, rest],
          melodyOnly,
        ),
      ];
      expect(
        melodyBlocks[4].some((x) => Math.abs(x) > 100),
        `${instrument} active melody`,
      ).toBe(true);
      // Block 36 is ~0.94s, past the melody release tail for every instrument.
      expect(
        melodyBlocks[36].every((x) => x === 0),
        `${instrument} released melody`,
      ).toBe(true);
    }
  });

  it('produces valid MP3 frames for non-default instruments', async () => {
    const events = new PlaybackService().computePlaybackSequence(
      unit(),
      createPlaybackOptions({ instrument: 'choir' }),
      false,
    );
    const file = await exportMp3(
      events,
      createPlaybackOptions({ instrument: 'choir' }),
    );
    expect(file.type).toBe('audio/mpeg');
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(0);
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1] & 0xfe).toBe(0xfa);
  });
});
