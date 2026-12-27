import { afterEach, describe, expect, it, vi } from 'vitest';
import { toReport } from '../src/contract/report.ts';
import { TEST_SET_TRACKS } from '../src/contract/test-set.ts';
import { FIRE, STOP, STOP_CLIPS, closeLive, interruptedRun, live } from './contract-harness.ts';

// The contract check against the in-process fake Live: a fired clip of the CUES track, and a stop of its track. This run
// takes about 22 s of Live's own time, so it has a file of its own and runs beside the others.

afterEach(async () => {
  vi.restoreAllMocks();
  await closeLive();
});

describe('the contract check, a fired clip', () => {
  it('records that a fired clip starts on the next bar line, from the CUES track first slot, and what a stop of its track does to it', async () => {
    // The stop the continue-after-stop step sends first comes after the fire step and the clip-stop step have
    // recorded what they saw. The run takes about 22 s to get there, the metronome step included.
    const { running, interrupt } = await interruptedRun(
      (message) => {
        const received = live?.received ?? [];
        const fired = received.findIndex((candidate) => candidate.address === FIRE);
        return fired >= 0 && message.address === STOP && received.indexOf(message) > fired;
      },
      TEST_SET_TRACKS,
      28_000,
    );

    interrupt();
    const record = await running;

    // The fire step's one fire, then the clip-stop step's stops and fires.
    const fire = { address: FIRE, args: [3, 0], types: 'ii' };
    const stop = { address: STOP_CLIPS, args: [3], types: 'i' };
    expect(live?.received.filter((message) => message.address === FIRE || message.address === STOP_CLIPS)).toEqual([fire, stop, fire, stop, fire, stop, fire]);
    expect(record.steps.find((step) => step.name === 'clip-slot-fire')?.observations).toEqual({
      'is_playing reply types': 'iiF iiT',
      'playing before the bar line': 'no',
      'playing after the bar line': 'yes',
      'starts on the next bar line': 'yes',
    });
    expect(toReport(record)).toContain('| A fired clip starts on the next bar line | yes | yes |');
    expect(record.steps.find((step) => step.name === 'clip-stop')).toMatchObject({
      observations: {
        'a playing clip plays on to the bar line': 'yes',
        'a waiting clip never starts': 'yes',
        'a clip fired after the stop starts': 'yes',
      },
      notes: [],
    });
    expect(toReport(record)).toContain("| A stop of the track's clips takes back a fired clip that waits for the bar line | yes | yes |");
    expect(toReport(record)).toContain('- CUES (not grouped)');
  }, 34_000);
});
