import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PLAYBACK_INSTRUMENT,
  isPlaybackInstrument,
  normalizePlaybackInstrument,
  PLAYBACK_INSTRUMENTS,
  SAMPLED_INSTRUMENTS,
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

  it('has a file and a measured tuning for each recorded note', () => {
    expect(['default', ...Object.keys(SAMPLED_INSTRUMENTS)]).toEqual([
      ...PLAYBACK_INSTRUMENTS,
    ]);
    for (const [id, { cents, notes }] of Object.entries(SAMPLED_INSTRUMENTS)) {
      expect(cents, id).toHaveLength(notes.length);
      const files = readdirSync(resolve('src/assets/samples', id));
      expect(files.sort(), id).toEqual(notes.map((note) => `${note}.mp3`));
    }
  });
});
