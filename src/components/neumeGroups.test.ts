import { describe, expect, it } from 'vitest';

import { allPhoneNeumes, neumeColumns, phoneNeumeGroups } from './neumeGroups';

describe('phone neume groups', () => {
  it('offers every neume of the desktop grid', () => {
    expect(new Set(allPhoneNeumes)).toEqual(new Set(neumeColumns.flat()));
  });

  it('never lists a neume twice in one group', () => {
    for (const neumes of Object.values(phoneNeumeGroups)) {
      expect(new Set(neumes).size).toBe(neumes.length);
    }
  });

  it('puts no neume under both Up and Down', () => {
    const down = new Set(phoneNeumeGroups.down);
    expect(phoneNeumeGroups.up.filter((neume) => down.has(neume))).toEqual([]);
  });
});
