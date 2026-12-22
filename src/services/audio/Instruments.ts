export const PLAYBACK_INSTRUMENTS = [
  'default',
  'choir',
  'piano',
  'organ',
  'strings',
  'plucked',
  'flute',
] as const;

export type PlaybackInstrument = (typeof PLAYBACK_INSTRUMENTS)[number];
export type SampledInstrument = Exclude<PlaybackInstrument, 'default'>;

export const DEFAULT_PLAYBACK_INSTRUMENT: PlaybackInstrument = 'default';

export function isPlaybackInstrument(
  value: unknown,
): value is PlaybackInstrument {
  return (PLAYBACK_INSTRUMENTS as readonly unknown[]).includes(value);
}

export function normalizePlaybackInstrument(
  value: unknown,
): PlaybackInstrument {
  return isPlaybackInstrument(value) ? value : DEFAULT_PLAYBACK_INSTRUMENT;
}

export interface SampledInstrumentSpec {
  // Whether the instrument holds a note for as long as it is played. The
  // others die away, so a long ison is struck again.
  sustained: boolean;
  // Seconds to fade in, and the time constant of the release.
  attack: number;
  release: number;
  // How far each recording is from equal temperament, in cents, measured from
  // the recordings. Chant intervals are small enough for this to matter.
  cents: readonly number[];
  // The MIDI note numbers that were recorded, which also name the files.
  notes: readonly number[];
}

function everyNote(first: number, step: number, count: number) {
  return Array.from({ length: count }, (_, i) => first + i * step);
}

const everyMinorThird = everyNote(36, 3, 20);

export const SAMPLED_INSTRUMENTS: Record<
  SampledInstrument,
  SampledInstrumentSpec
> = {
  choir: {
    sustained: true,
    attack: 0.04,
    release: 0.1,
    cents: [0, -4, 2, 1, -1, 1, -1, 1, 1, -1, 0, 0, -1, 6, 2, 4, -6],
    notes: everyNote(46, 2, 17),
  },
  piano: {
    sustained: false,
    attack: 0.001,
    release: 0.09,
    cents: [1, -6, -6, -3, -1, -2, -2, 0, 0, 1, 0, 0, 2, 3, 3, 3, 3, 5, 4, 7],
    notes: everyMinorThird,
  },
  organ: {
    sustained: true,
    attack: 0.015,
    release: 0.06,
    cents: [9, 16, 9, 10, 10, 9, 8, 9, 6, 9, 6, 7, 5, 8, 6, 9, 7, 8, 4, 8],
    notes: everyMinorThird,
  },
  strings: {
    sustained: true,
    attack: 0.04,
    release: 0.1,
    cents: [
      4, -9, -4, -3, -2, -1, -10, -4, 1, 1, -3, -2, 1, 3, 5, 5, -2, -1, -1, -1,
    ],
    notes: everyMinorThird,
  },
  plucked: {
    sustained: false,
    attack: 0.001,
    release: 0.12,
    cents: [
      -1, -1, -1, 2, 2, 0, -2, -2, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1,
      -1,
    ],
    notes: everyMinorThird,
  },
  flute: {
    sustained: true,
    attack: 0.03,
    release: 0.05,
    cents: [7, 7, 6, 7, 6, 6, 6, 6, 5, 7, 5, 4, -1, -2, 1, 2, 3, 2, 2, 2],
    notes: everyMinorThird,
  },
};
