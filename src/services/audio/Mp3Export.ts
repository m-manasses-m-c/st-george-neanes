import { Mp3Encoder } from 'virtual:lamejs';

import {
  getBeatTimes,
  type PlaybackOptions,
  type PlaybackSequenceEvent,
  selectTracks,
} from './PlaybackService';
import {
  type InstrumentSample,
  nearestSample,
  needsIsonRestrike,
  SAMPLE_RATE,
  type SampleSet,
} from './Samples';

const sampleRate = SAMPLE_RATE;
const blockSize = 1152;
const release = 0.12;
const gain = (db: number) => 10 ** ((db - 7) / 20);

export type Mix = Pick<
  PlaybackOptions,
  'mode' | 'volumeMelody' | 'volumeIson'
> & {
  // The recorded instrument. Without one, the synthesizer plays.
  samples?: SampleSet | null;
};

interface PcmVoice {
  attack(time: number, frequency: number, end: number): void;
  stop(time: number): void;
  sample(time: number): number;
}

// Render the default voice from the playback clock without allocating an
// AudioBuffer for the whole score or switching the live audio context.
class Voice implements PcmVoice {
  private start = 0;
  private end = 0;
  private frequency = 0;
  private transition = 0;

  constructor(
    private volume: number,
    private click = false,
    private sine = false,
  ) {}

  attack(time: number, frequency: number, end: number) {
    // Ramp out the previous sample over the attack to avoid clicks at pitch changes.
    this.transition = this.sample(time);
    this.start = time;
    this.frequency = frequency;
    this.end = end;
  }

  stop(time: number) {
    this.end = Math.min(this.end, time);
  }

  sample(time: number) {
    const tail = this.click ? 0.03 : release;
    if (!this.frequency || time >= this.end + tail) {
      return 0;
    }
    const age = time - this.start;
    const phase = (age * this.frequency) % 1;
    const wave = this.sine
      ? Math.sin(2 * Math.PI * phase)
      : 1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5);
    const envelope = this.click
      ? Math.min(age / 0.001, Math.max(0, 1 - age / 0.06))
      : Math.min(age / 0.005, Math.max(0.3, 1 - 7 * age));
    const fade = Math.min(1, (this.end + tail - time) / tail);
    return (
      this.volume * wave * envelope * fade * fade +
      this.transition * Math.max(0, 1 - age / 0.005)
    );
  }
}

interface SampledNote {
  sample: InstrumentSample;
  position: number;
  step: number;
  start: number;
  end: number;
}

// Renders the recordings the way the live voice plays them, in mono. The
// channels hold different room sound, so adding them would hollow the tone.
class SampledPcmVoice implements PcmVoice {
  private notes: SampledNote[] = [];

  constructor(
    private readonly volume: number,
    private readonly set: SampleSet,
  ) {}

  attack(time: number, frequency: number, end: number) {
    this.stop(time);
    const sample = nearestSample(this.set, frequency);
    this.notes.push({
      sample,
      position: 0,
      step: frequency / sample.frequency,
      start: time,
      end,
    });
  }

  stop(time: number) {
    const note = this.notes.at(-1);
    if (note) {
      note.end = Math.min(note.end, time);
    }
  }

  sample(time: number) {
    const { attack, release } = this.set;
    let sum = 0;
    let finished = false;
    for (const note of this.notes) {
      const { sample } = note;
      const [data] = sample.channels;
      const end = Math.max(note.end, note.start + attack);
      if (time >= end + release * 7 || note.position >= data.length) {
        finished = true;
        continue;
      }
      const index = Math.floor(note.position);
      const envelope =
        Math.min(1, (time - note.start) / attack) *
        (time > end ? Math.exp((end - time) / release) : 1);
      sum +=
        interpolate(sample, index, note.position - index) *
        envelope *
        sample.gain;
      note.position += note.step;
      if (sample.loop && note.position >= sample.loop.end) {
        note.position -= sample.loop.end - sample.loop.start;
      }
    }
    if (finished) {
      this.notes = this.notes.filter(
        (note) =>
          time < Math.max(note.end, note.start + attack) + release * 7 &&
          note.position < note.sample.channels[0].length,
      );
    }
    return sum * this.volume;
  }
}

// Cubic interpolation between recorded samples, continuing across the loop.
function interpolate(sample: InstrumentSample, index: number, t: number) {
  const [data] = sample.channels;
  const at = (i: number) =>
    sample.loop && i >= sample.loop.end
      ? data[i - sample.loop.end + sample.loop.start]
      : (data[i] ?? 0);
  const a = at(index - 1);
  const b = at(index);
  const c = at(index + 1);
  const d = at(index + 2);
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}

export function* renderSamples(
  events: readonly PlaybackSequenceEvent[],
  mix: Mix,
) {
  if (!events.length) {
    return;
  }
  const last = events[events.length - 1];
  const end = last.absoluteTime + last.duration;
  if (
    !Number.isFinite(end) ||
    events.some((e) => !(e.bpm > 0) || !Number.isFinite(e.bpm))
  ) {
    throw new RangeError('Invalid score timing');
  }
  const set = mix.samples ?? null;
  const createVoice = (volume: number): PcmVoice =>
    set ? new SampledPcmVoice(volume, set) : new Voice(volume);
  const beats = getBeatTimes(events, 'absoluteTime');
  const melody = createVoice(gain(mix.volumeMelody));
  const ison = createVoice(gain(mix.volumeIson));
  const click = new Voice(gain(mix.volumeMelody - 2), true);
  const beat = new Voice(gain(mix.volumeMelody - 12), true, true);
  const tail = set ? set.release * 7 : release;
  const length = Math.ceil((end + tail) * sampleRate);
  let index = 0;
  let beatIndex = 0;
  let currentIson = 0;
  let isonStart = 0;
  for (let offset = 0; offset < length; offset += blockSize) {
    const samples = new Int16Array(Math.min(blockSize, length - offset));
    for (let i = 0; i < samples.length; i++) {
      const time = (offset + i) / sampleRate;
      while (index < events.length && events[index].absoluteTime <= time) {
        const event = events[index++];
        const start = event.absoluteTime;
        if (event.type === 'click') {
          click.attack(start, 1568, start + 0.04);
        } else if (event.type === 'note') {
          const tracks = selectTracks(event, mix.mode);
          if (tracks.melody) {
            melody.attack(start, tracks.melody, start + event.duration);
          }
          if (tracks.ison === 0) {
            ison.stop(start);
            currentIson = 0;
          } else if (
            tracks.ison &&
            (tracks.unison ||
              tracks.ison !== currentIson ||
              needsIsonRestrike(set, start - isonStart))
          ) {
            ison.attack(start, tracks.ison, end);
            isonStart = start;
            currentIson = tracks.unison ? -1 : tracks.ison;
          }
        }
      }
      while (beatIndex < beats.length && beats[beatIndex] <= time) {
        const start = beats[beatIndex++];
        beat.attack(start, 784, start + 0.03);
      }
      const value =
        melody.sample(time) +
        ison.sample(time) +
        click.sample(time) +
        beat.sample(time);
      samples[i] = Math.round(Math.max(-1, Math.min(1, value)) * 32767);
    }
    yield samples;
  }
}

export async function exportMp3(
  events: readonly PlaybackSequenceEvent[],
  mix: Mix,
) {
  const encoder = new Mp3Encoder(1, sampleRate, 128);
  const parts: BlobPart[] = [];
  let nextYield = performance.now() + 30;
  for (const block of renderSamples(events, mix)) {
    const encoded = encoder.encodeBuffer(block);
    if (encoded.length) {
      parts.push(new Uint8Array(encoded));
    }
    // Let the editor repaint and respond to touches on long scores.
    if (performance.now() >= nextYield) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      nextYield = performance.now() + 30;
    }
  }
  parts.push(new Uint8Array(encoder.flush()));
  return new Blob(parts, { type: 'audio/mpeg' });
}
