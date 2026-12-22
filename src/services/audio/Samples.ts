import {
  FIRST_SAMPLE_NOTE,
  normalizePlaybackInstrument,
  type PlaybackInstrument,
  SAMPLE_NOTE_STEP,
  SAMPLED_INSTRUMENTS,
  type SampledInstrument,
} from './Instruments';

export const SAMPLE_RATE = 44100;

// Matches the loudness of a held synthesizer note.
const targetLevel = 0.17;
const loopFadeSeconds = 0.4;
const loopSearchSeconds = 0.05;
const isonRestrikeSeconds = 2.2;

export interface InstrumentSample {
  // The pitch that was actually recorded.
  frequency: number;
  channels: Float32Array[];
  gain: number;
  // Sample positions of a seamless loop, for instruments that hold a note.
  loop?: { start: number; end: number };
}

export interface SampleSet {
  attack: number;
  release: number;
  sustained: boolean;
  samples: InstrumentSample[];
}

function rms(data: Float32Array, start: number, end: number) {
  let sum = 0;
  for (let i = start; i < end; i++) {
    sum += data[i] * data[i];
  }
  return Math.sqrt(sum / Math.max(1, end - start));
}

// Finds the loop length at which the end of the recording best matches the
// passage that will follow it.
function findLoop(data: Float32Array, end: number, longest: number) {
  const fade = Math.floor(loopFadeSeconds * SAMPLE_RATE);
  const shortest = longest - Math.floor(loopSearchSeconds * SAMPLE_RATE);
  let best = { length: longest, correlation: -1 };
  for (let length = shortest; length <= longest; length++) {
    let cross = 0;
    let a = 0;
    let b = 0;
    for (let i = end - fade; i < end; i += 8) {
      const x = data[i];
      const y = data[i - length];
      cross += x * y;
      a += x * x;
      b += y * y;
    }
    const correlation = cross / Math.sqrt(a * b || 1);
    if (correlation > best.correlation) {
      best = { length, correlation };
    }
  }
  return best;
}

export function prepareSample(
  recording: readonly Float32Array[],
  frequency: number,
  sustained: boolean,
): InstrumentSample {
  const [main] = recording;
  const seconds = (value: number) => Math.floor(value * SAMPLE_RATE);

  if (!sustained) {
    const peak = main.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    const onset = main.findIndex((x) => Math.abs(x) > peak * 0.02);
    const start = Math.max(0, onset - 32);
    const level = rms(main, start, start + seconds(0.4));
    const fade = seconds(0.5);
    const channels = recording.map((channel) => {
      const data = channel.slice(start);
      for (let i = 0; i < fade; i++) {
        data[data.length - 1 - i] *= i / fade;
      }
      return data;
    });
    return { frequency, channels, gain: targetLevel / level };
  }

  const level = rms(main, seconds(0.8), seconds(2.6));
  const block = seconds(0.01);
  // Skip the slow swell, so quick notes speak in time.
  let start = 0;
  while (
    start < seconds(0.5) &&
    rms(main, start, start + block) < level * 0.4
  ) {
    start += block;
  }

  const end = main.length - seconds(0.05);
  const { length, correlation } = findLoop(
    main,
    end,
    end - start - seconds(0.3) - seconds(loopFadeSeconds),
  );
  const fade = seconds(loopFadeSeconds);
  const channels = recording.map((channel) => {
    const data = channel.slice(start, end);
    for (let i = 0; i < fade; i++) {
      const angle = (i / fade) * (Math.PI / 2);
      const a = Math.cos(angle);
      const b = Math.sin(angle);
      const position = end - fade + i;
      // Keep the level steady whether or not the two passages are in phase.
      data[position - start] =
        (a * channel[position] + b * channel[position - length]) /
        Math.sqrt(1 + 2 * a * b * correlation);
    }
    return data;
  });
  return {
    frequency,
    channels,
    gain: targetLevel / level,
    loop: { start: end - start - length, end: end - start },
  };
}

export function nearestSample(set: SampleSet, frequency: number) {
  const distance = (sample: InstrumentSample) =>
    Math.abs(Math.log2(frequency / sample.frequency));
  return set.samples.reduce((best, sample) =>
    distance(sample) < distance(best) ? sample : best,
  );
}

export function needsIsonRestrike(
  set: SampleSet | null,
  secondsSinceAttack: number,
) {
  return (
    set != null && !set.sustained && secondsSinceAttack >= isonRestrikeSeconds
  );
}

const sampleUrls = import.meta.glob<string>('../../assets/samples/*/*.mp3', {
  query: '?url',
  import: 'default',
  eager: true,
});

async function fetchSamples(instrument: SampledInstrument): Promise<SampleSet> {
  const { cents, attack, release, sustained } = SAMPLED_INSTRUMENTS[instrument];
  // Decodes without the live audio context, which needs a user gesture.
  const decoder = new OfflineAudioContext(2, 1, SAMPLE_RATE);
  const samples = await Promise.all(
    cents.map(async (offset, i) => {
      const note = FIRST_SAMPLE_NOTE + i * SAMPLE_NOTE_STEP;
      const response = await fetch(
        sampleUrls[`../../assets/samples/${instrument}/${note}.mp3`],
      );
      if (!response.ok) {
        throw new Error(`Could not load instrument sound: ${response.status}`);
      }
      const audio = await decoder.decodeAudioData(await response.arrayBuffer());
      const channels = Array.from({ length: audio.numberOfChannels }, (_, c) =>
        audio.getChannelData(c),
      );
      const frequency = 440 * 2 ** ((note - 69 + offset / 100) / 12);
      return prepareSample(channels, frequency, sustained);
    }),
  );
  return { attack, release, sustained, samples };
}

// Decoded recordings are large, so only the latest instrument is kept.
let loaded: { instrument: string; set: Promise<SampleSet> } | undefined;

// Returns null for the synthesizer, which needs no recordings.
export async function loadSamples(
  instrument: PlaybackInstrument,
): Promise<SampleSet | null> {
  const id = normalizePlaybackInstrument(instrument);
  if (id === 'default') {
    return null;
  }
  if (loaded?.instrument !== id) {
    const entry = { instrument: id, set: fetchSamples(id) };
    loaded = entry;
    entry.set.catch(() => {
      if (loaded === entry) {
        loaded = undefined;
      }
    });
  }
  return loaded.set;
}
