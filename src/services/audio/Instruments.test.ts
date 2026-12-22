import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PLAYBACK_INSTRUMENT,
  getInstrumentProfile,
  INSTRUMENT_PROFILES,
  isPlaybackInstrument,
  normalizePlaybackInstrument,
  PLAYBACK_INSTRUMENTS,
  type PlaybackInstrument,
} from './Instruments';

describe('Instruments', () => {
  it('defines default plus all musical instruments', () => {
    expect(DEFAULT_PLAYBACK_INSTRUMENT).toBe('default');
    expect(PLAYBACK_INSTRUMENTS).toEqual([
      'default',
      'choir',
      'piano',
      'organ',
      'strings',
      'plucked',
      'flute',
    ]);
  });

  it('validates and normalizes instrument identifiers', () => {
    for (const instrument of PLAYBACK_INSTRUMENTS) {
      expect(isPlaybackInstrument(instrument)).toBe(true);
      expect(normalizePlaybackInstrument(instrument)).toBe(instrument);
    }

    for (const invalid of [
      undefined,
      null,
      '',
      'unknown',
      'Choir',
      123,
      {},
      [],
    ]) {
      expect(isPlaybackInstrument(invalid)).toBe(false);
      expect(normalizePlaybackInstrument(invalid)).toBe('default');
    }
  });

  it('provides well-formed acoustic profiles for every instrument', () => {
    for (const id of PLAYBACK_INSTRUMENTS) {
      const profile = getInstrumentProfile(id);
      expect(profile).toBe(INSTRUMENT_PROFILES[id]);
      expect(profile.id).toBe(id);
      expect(profile.detuneCents.length).toBeGreaterThanOrEqual(1);
      expect(profile.lowpassHz.melody).toBeGreaterThan(200);
      expect(profile.lowpassHz.ison).toBeGreaterThan(200);
      expect(profile.pcmGain).toBeGreaterThan(0);

      for (const role of ['melody', 'ison'] as const) {
        const env = profile.envelope[role];
        expect(env.attack).toBeGreaterThan(0);
        expect(env.decay).toBeGreaterThan(0);
        expect(env.sustain).toBeGreaterThan(0);
        expect(env.sustain).toBeLessThanOrEqual(1);
        expect(env.release).toBeGreaterThan(0);
      }

      if (id === 'default') {
        expect(profile.partials).toEqual([]);
      } else {
        expect(profile.partials.length).toBeGreaterThanOrEqual(4);
        expect(profile.partials[0]).toBeGreaterThan(0);
        expect(
          profile.partials.every((p) => Number.isFinite(p) && p >= 0),
        ).toBe(true);
      }
    }
  });

  it('falls back to the default profile for invalid runtime values', () => {
    const profile = getInstrumentProfile(
      'invalid-id' as unknown as PlaybackInstrument,
    );
    expect(profile.id).toBe('default');
  });

  it('gives distinct acoustic features to choir, piano, organ, strings, plucked, and flute', () => {
    expect(INSTRUMENT_PROFILES.choir.formants?.length).toBeGreaterThanOrEqual(
      3,
    );
    expect(INSTRUMENT_PROFILES.choir.detuneCents.length).toBeGreaterThan(1);
    expect(
      INSTRUMENT_PROFILES.choir.vibrato?.melody.depthCents,
    ).toBeGreaterThan(0);

    expect(INSTRUMENT_PROFILES.piano.harmonicDecay).toBeGreaterThan(0);
    expect(INSTRUMENT_PROFILES.piano.filterEnvelope).toBeDefined();
    expect(INSTRUMENT_PROFILES.piano.envelope.melody.attack).toBeLessThan(0.01);

    expect(INSTRUMENT_PROFILES.organ.envelope.melody.sustain).toBeGreaterThan(
      0.85,
    );
    expect(INSTRUMENT_PROFILES.organ.envelope.ison.sustain).toBeGreaterThan(
      0.85,
    );

    expect(INSTRUMENT_PROFILES.strings.envelope.melody.attack).toBeGreaterThan(
      0.05,
    );
    expect(INSTRUMENT_PROFILES.strings.detuneCents.length).toBeGreaterThan(1);

    expect(INSTRUMENT_PROFILES.plucked.harmonicDecay).toBeGreaterThan(
      INSTRUMENT_PROFILES.piano.harmonicDecay,
    );
    expect(INSTRUMENT_PROFILES.plucked.envelope.melody.attack).toBeLessThan(
      0.005,
    );

    expect(INSTRUMENT_PROFILES.flute.breathNoise).toBeDefined();
    expect(
      INSTRUMENT_PROFILES.flute.vibrato?.melody.depthCents,
    ).toBeGreaterThan(0);
  });
});
