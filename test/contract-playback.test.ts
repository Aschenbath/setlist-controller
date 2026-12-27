import { afterEach, describe, expect, it, vi } from 'vitest';
import { INTERRUPTED } from '../src/contract/run.ts';
import { TEST_SET_TRACKS } from '../src/contract/test-set.ts';
import { CONTINUE, JUMP, LOOP, STOP, afterStart, closeLive, interruptedRun, live } from './contract-harness.ts';

// The contract check against the in-process fake Live: starting and stopping Live, and a jump and continue_playing.

afterEach(async () => {
  vi.restoreAllMocks();
  await closeLive();
});

describe('the contract check, starting and stopping Live', () => {
  it('stops Live and turns the loop off when it is interrupted after Live started playing', async () => {
    const { running, interrupt } = await interruptedRun();

    interrupt();

    expect((await running).aborted).toBe(INTERRUPTED);
    await vi.waitFor(() => expect(afterStart().map((message) => message.address)).toEqual(expect.arrayContaining([STOP, LOOP])));
    expect(afterStart().find((message) => message.address === LOOP)?.args).toEqual([0]);
  }, 10_000);

  it('records that a jump then start_playing plays from the locator, and that continue_playing after a stop and a jump resumes at the stop point', async () => {
    // The first jump the fake Live receives after the run's continue_playing is the next step's, so by
    // then the continue-after-stop step has recorded what it saw.
    const { running, interrupt } = await interruptedRun(
      (message) => {
        const received = live?.received ?? [];
        const continued = received.findIndex((candidate) => candidate.address === CONTINUE);
        return continued >= 0 && message.address === JUMP && received.indexOf(message) > continued;
      },
      TEST_SET_TRACKS,
      32_000,
    );

    interrupt();
    const record = await running;

    const observed = (step: string, observation: string) => record.steps.find((candidate) => candidate.name === step)?.observations[observation];
    expect(observed('jump-then-start', 'plays from the locator')).toBe('yes');
    expect(observed('continue-after-stop', 'resumes at the stop point')).toBe('yes');
  }, 38_000);
});
