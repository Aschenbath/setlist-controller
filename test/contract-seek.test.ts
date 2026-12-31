import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_SET_TRACKS } from '../src/contract/test-set.ts';
import { JUMP, SET_TIME, START, closeLive, interruptedRun, live } from './contract-harness.ts';

// The contract check against the in-process fake Live: a jump and continue_playing, and a set current_song_time while
// stopped. This run takes about 32 s of Live's own time, the longest of the suite, so it has a file of its own and runs
// beside the others.

afterEach(async () => {
  vi.restoreAllMocks();
  await closeLive();
});

describe('the contract check, a set current_song_time while stopped', () => {
  it('records how a set current_song_time while stopped behaves, as the fake Live assumes from setlist-controller-archive#619', async () => {
    // The parked seek step starts Live in the Chorus again once it has recorded what it saw: the third
    // start_playing after the first set current_song_time to the sought bar, beat 24. The count-in
    // steps before the seek steps set beat 20, so they do not count. Every seek step has recorded its
    // own by then.
    const { running, interrupt } = await interruptedRun(
      (message) => {
        const received = live?.received ?? [];
        const firstSet = received.findIndex((candidate) => candidate.address === SET_TIME && candidate.args[0] === 24);
        return firstSet >= 0 && message.address === START && received.slice(firstSet).filter((candidate) => candidate.address === START).length >= 3;
      },
      TEST_SET_TRACKS,
      35_000,
    );

    interrupt();
    const record = await running;

    const observed = (step: string, observation: string) => record.steps.find((candidate) => candidate.name === step)?.observations[observation];
    // The steps before the seek steps: a jump then start_playing, and a stop, a jump and continue_playing.
    expect(observed('jump-then-start', 'plays from the locator')).toBe('yes');
    expect(observed('continue-after-stop', 'resumes at the stop point')).toBe('yes');
    expect(observed('set-while-stopped', 'reports the sought beat at once')).toBe('yes');
    expect(observed('set-while-stopped', 'leaves the loop on')).toBe('yes');
    expect(observed('set-while-stopped', 'continue_playing resumes at the stop point')).toBe('yes');
    expect(observed('start-after-set', 'start_playing ignores the sought beat')).toBe('yes');
    expect(observed('parked-seek', 'plays from the sought bar')).toBe('yes');
    // The parked seek: the jump while stopped, then the start and the set back to back.
    const parked = live?.received.filter((message) => [JUMP, START, SET_TIME].includes(message.address)).slice(-5, -2);
    expect(parked?.map((message) => [message.address, ...message.args])).toEqual([
      [JUMP, 1],
      [START],
      [SET_TIME, 24],
    ]);
  }, 40_000);
});
