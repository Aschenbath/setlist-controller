import { describe, expect, it } from 'vitest';
import { orderNameMatches } from '../src/set-builder/name-rule.ts';

// How a Planning Center order entry names a section of the song file, in the set builder only: the same name, or the
// same name with a number after it.
describe('the order name rule', () => {
  it('matches the same name, or the same name with a whole number after it, by the name rule', () => {
    expect(orderNameMatches('Chorus', 'Chorus')).toBe(true);
    expect(orderNameMatches('Chorus', 'Chorus 1')).toBe(true);
    expect(orderNameMatches('Chorus', 'chorus  2')).toBe(true);
    expect(orderNameMatches(' bridge ', 'Bridge 12')).toBe(true);
    expect(orderNameMatches('Chorus 2', 'chorus 2')).toBe(true);
  });

  it('never matches a numbered name to the bare one, another name that holds it, or a number that is not whole', () => {
    expect(orderNameMatches('Chorus 1', 'Chorus')).toBe(false);
    expect(orderNameMatches('Chorus', 'Pre Chorus')).toBe(false);
    expect(orderNameMatches('Chorus', 'Chorus Tag')).toBe(false);
    expect(orderNameMatches('Chorus', 'Chorus 2b')).toBe(false);
    expect(orderNameMatches('Chorus', 'Chorus1')).toBe(false);
  });
});
