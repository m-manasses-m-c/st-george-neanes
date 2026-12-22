import { describe, expect, it } from 'vitest';

import { matchesName } from './matchesName';

describe('matchesName', () => {
  it('finds all words in any order, ignoring case', () => {
    expect(matchesName('Oligon with Kentimata Below', 'kent olig')).toBe(true);
    expect(matchesName('Oligon with Kentimata Below', 'kent petasti')).toBe(
      false,
    );
  });

  it('ignores accents', () => {
    expect(matchesName('Ολίγον', 'ολιγ')).toBe(true);
    expect(matchesName('Oligon', 'olígon')).toBe(true);
  });

  it('finds both common spellings of eta', () => {
    expect(matchesName('Oligon with Kent\u0113ma', 'kentima')).toBe(true);
    expect(matchesName('Oligon with Kent\u0113ma', 'kentema')).toBe(true);
    expect(matchesName('Yps\u0113l\u0113', 'ypsili')).toBe(true);
  });

  it('matches everything while the query is empty', () => {
    expect(matchesName('Ison', ' ')).toBe(true);
  });
});
