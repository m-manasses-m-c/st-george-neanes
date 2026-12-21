import { describe, expect, it } from 'vitest';

import { ModeKeyElement, NoteElement, TextBoxElement } from '@/models/Element';
import { QuantitativeNeume } from '@/models/Neumes';

import { exportMp3, renderSamples } from './Mp3Export';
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
});
