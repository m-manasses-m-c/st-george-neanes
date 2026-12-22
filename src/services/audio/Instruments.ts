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

export const DEFAULT_PLAYBACK_INSTRUMENT: PlaybackInstrument = 'default';

export type VoiceRole = 'melody' | 'ison';

export interface EnvelopeSpec {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export interface VibratoSpec {
  rateHz: number;
  depthCents: number;
  delaySec: number;
}

export interface FilterEnvelopeSpec {
  baseFrequencyHz: number;
  octaves: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  q: number;
}

export interface FormantSpec {
  frequencyHz: number;
  q: number;
  gainDb: number;
}

export interface BreathNoiseSpec {
  level: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  centerHz: number;
  q: number;
}

export interface TransientSpec {
  level: number;
  decaySec: number;
  frequencyRatio: number;
}

export interface InstrumentProfile {
  id: PlaybackInstrument;
  // Relative amplitudes of harmonics 1..N. Empty for 'default' (raw triangle).
  partials: readonly number[];
  // Per-harmonic exponential damping coefficient (1/s) for PCM synthesis.
  harmonicDecay: number;
  // Ensemble unison detune offsets in cents; length 1 means solo voice.
  detuneCents: readonly number[];
  // Optional lowpass filter envelope for percussive or bowed spectral shaping.
  filterEnvelope?: FilterEnvelopeSpec;
  // Static lowpass cutoff per voice role to tame high harmonics.
  lowpassHz: Record<VoiceRole, number>;
  // Optional formant or body resonance peaking filters.
  formants?: readonly FormantSpec[];
  // Optional pitch vibrato per voice role.
  vibrato?: Record<VoiceRole, VibratoSpec>;
  // Optional breath / chiff noise layer (e.g. flute/ney).
  breathNoise?: BreathNoiseSpec;
  // Amplitude envelope per voice role.
  envelope: Record<VoiceRole, EnvelopeSpec>;
  // Output level calibration for Tone.js live chain (dB).
  toneGainDb: number;
  // Output level calibration for PCM synthesis (linear scale).
  pcmGain: number;
  // Brief attack transient for hammered/plucked PCM onset.
  pcmTransient?: TransientSpec;
}

const PLAYBACK_INSTRUMENT_SET: ReadonlySet<string> = new Set(
  PLAYBACK_INSTRUMENTS,
);

export function isPlaybackInstrument(
  value: unknown,
): value is PlaybackInstrument {
  return typeof value === 'string' && PLAYBACK_INSTRUMENT_SET.has(value);
}

export function normalizePlaybackInstrument(
  value: unknown,
): PlaybackInstrument {
  return isPlaybackInstrument(value) ? value : DEFAULT_PLAYBACK_INSTRUMENT;
}

export const INSTRUMENT_PROFILES: Readonly<
  Record<PlaybackInstrument, InstrumentProfile>
> = {
  default: {
    id: 'default',
    partials: [],
    harmonicDecay: 0,
    detuneCents: [0],
    lowpassHz: { melody: 20000, ison: 20000 },
    envelope: {
      melody: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.12 },
      ison: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.12 },
    },
    toneGainDb: 0,
    pcmGain: 1,
  },
  choir: {
    id: 'choir',
    partials: [1.0, 0.72, 0.52, 0.36, 0.24, 0.16, 0.1, 0.06, 0.035, 0.02],
    harmonicDecay: 0,
    detuneCents: [-12, 0, 12],
    lowpassHz: { melody: 2800, ison: 2100 },
    formants: [
      { frequencyHz: 520, q: 3.0, gainDb: 6.5 },
      { frequencyHz: 1120, q: 3.8, gainDb: 4.5 },
      { frequencyHz: 2550, q: 4.2, gainDb: 2.5 },
    ],
    vibrato: {
      melody: { rateHz: 5.2, depthCents: 10, delaySec: 0.18 },
      ison: { rateHz: 4.6, depthCents: 6, delaySec: 0.25 },
    },
    envelope: {
      melody: { attack: 0.075, decay: 0.12, sustain: 0.82, release: 0.28 },
      ison: { attack: 0.14, decay: 0.15, sustain: 0.85, release: 0.35 },
    },
    toneGainDb: 1.5,
    pcmGain: 0.42,
  },
  piano: {
    id: 'piano',
    partials: [1.0, 0.62, 0.38, 0.24, 0.15, 0.1, 0.06, 0.035],
    harmonicDecay: 2.8,
    detuneCents: [-2.5, 2.5],
    filterEnvelope: {
      baseFrequencyHz: 620,
      octaves: 2.8,
      attack: 0.004,
      decay: 0.36,
      sustain: 0.22,
      release: 0.28,
      q: 0.8,
    },
    lowpassHz: { melody: 5200, ison: 3200 },
    formants: [{ frequencyHz: 280, q: 1.0, gainDb: 2.5 }],
    envelope: {
      melody: { attack: 0.005, decay: 0.95, sustain: 0.28, release: 0.26 },
      ison: { attack: 0.012, decay: 1.1, sustain: 0.44, release: 0.32 },
    },
    toneGainDb: 3.5,
    pcmGain: 0.62,
    pcmTransient: { level: 0.14, decaySec: 0.007, frequencyRatio: 3.1 },
  },
  organ: {
    id: 'organ',
    // Pipe organ drawbar registration: 8', 4', 2-2/3', 2', 1-3/5', 1-1/3', 1'.
    partials: [1.0, 0.62, 0.34, 0.26, 0.1, 0.12, 0.03, 0.07],
    harmonicDecay: 0,
    detuneCents: [-4, 4],
    lowpassHz: { melody: 3400, ison: 2100 },
    formants: [{ frequencyHz: 420, q: 0.9, gainDb: 2.0 }],
    envelope: {
      melody: { attack: 0.028, decay: 0.04, sustain: 0.92, release: 0.18 },
      ison: { attack: 0.055, decay: 0.05, sustain: 0.94, release: 0.24 },
    },
    toneGainDb: 1.5,
    pcmGain: 0.38,
  },
  strings: {
    id: 'strings',
    partials: [1.0, 0.68, 0.48, 0.34, 0.25, 0.19, 0.14, 0.1, 0.07, 0.05],
    harmonicDecay: 0,
    detuneCents: [-10, 0, 10],
    filterEnvelope: {
      baseFrequencyHz: 950,
      octaves: 1.5,
      attack: 0.14,
      decay: 0.28,
      sustain: 0.72,
      release: 0.3,
      q: 0.9,
    },
    lowpassHz: { melody: 3600, ison: 2200 },
    formants: [
      { frequencyHz: 360, q: 1.3, gainDb: 3.5 },
      { frequencyHz: 1450, q: 1.8, gainDb: 2.0 },
    ],
    vibrato: {
      melody: { rateHz: 5.5, depthCents: 9, delaySec: 0.22 },
      ison: { rateHz: 4.8, depthCents: 5, delaySec: 0.3 },
    },
    envelope: {
      melody: { attack: 0.095, decay: 0.12, sustain: 0.84, release: 0.3 },
      ison: { attack: 0.18, decay: 0.15, sustain: 0.88, release: 0.38 },
    },
    toneGainDb: 2.5,
    pcmGain: 0.44,
  },
  plucked: {
    id: 'plucked',
    partials: [1.0, 0.76, 0.56, 0.42, 0.3, 0.22, 0.16, 0.11, 0.07, 0.04],
    harmonicDecay: 5.5,
    detuneCents: [-3.5, 3.5],
    filterEnvelope: {
      baseFrequencyHz: 420,
      octaves: 3.3,
      attack: 0.002,
      decay: 0.19,
      sustain: 0.14,
      release: 0.2,
      q: 1.5,
    },
    lowpassHz: { melody: 4600, ison: 2600 },
    formants: [
      { frequencyHz: 260, q: 2.2, gainDb: 4.5 },
      { frequencyHz: 840, q: 2.0, gainDb: 2.0 },
    ],
    envelope: {
      melody: { attack: 0.003, decay: 0.48, sustain: 0.18, release: 0.22 },
      ison: { attack: 0.008, decay: 0.65, sustain: 0.36, release: 0.28 },
    },
    toneGainDb: 3.5,
    pcmGain: 0.64,
    pcmTransient: { level: 0.18, decaySec: 0.005, frequencyRatio: 4.3 },
  },
  flute: {
    id: 'flute',
    partials: [1.0, 0.36, 0.14, 0.055, 0.025, 0.01],
    harmonicDecay: 0,
    detuneCents: [0],
    lowpassHz: { melody: 3400, ison: 2200 },
    vibrato: {
      melody: { rateHz: 5.0, depthCents: 11, delaySec: 0.18 },
      ison: { rateHz: 4.4, depthCents: 6, delaySec: 0.25 },
    },
    breathNoise: {
      level: 0.11,
      attack: 0.012,
      decay: 0.08,
      sustain: 0.16,
      release: 0.07,
      centerHz: 2200,
      q: 1.8,
    },
    envelope: {
      melody: { attack: 0.045, decay: 0.08, sustain: 0.86, release: 0.16 },
      ison: { attack: 0.09, decay: 0.1, sustain: 0.88, release: 0.24 },
    },
    toneGainDb: -1.0,
    pcmGain: 0.42,
  },
};

export function getInstrumentProfile(
  instrument: PlaybackInstrument,
): InstrumentProfile {
  return INSTRUMENT_PROFILES[normalizePlaybackInstrument(instrument)];
}
