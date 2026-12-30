import { afterEach, expect, vi } from 'vitest';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import type { Connection, ProducerSnapshot } from '../src/shared/snapshot.ts';
import { fakeTarget, type FakeTarget } from './fake-target.ts';
import { loaded, startRig, type LiveSetup, type Rig, type RigOptions } from './harness.ts';

// At 120 BPM in 4/4 a beat is 500 ms and a bar is 4 beats.
export const BEAT_MS = 500;

// Live reports the playhead as float32, so a position is compared within a hair.
export const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 1e-3;

export const rowOf = (snapshot: ProducerSnapshot, name: string): Connection | undefined => snapshot.connections.find((row) => row.name === name);

// The rig armedRig started last.
export let rig: Rig | undefined;

export async function closeRig(): Promise<void> {
  const closing = rig;
  rig = undefined;
  await closing?.close();
}

// Registered once by each test file that starts an armed rig.
export const closeAfterEach = () => afterEach(closeRig);

// A rig whose fake Live starts where `setup` puts it, with the given fake targets online and armed by
// the producer, and a leader connected, once both pages see the set. Every helper waits for the
// producer to see the change it makes, and a cue reaches a target before the pages hear of the change
// that raised it.
export async function armedRig(
  cuePoints: CuePoint[],
  setup: LiveSetup,
  targets: FakeTarget[] = [fakeTarget({ name: 'propresenter', label: 'ProPresenter' })],
  options: Omit<RigOptions, 'targets'> = {},
) {
  const started = await startRig(cuePoints, setup, { ...options, targets });
  rig = started;
  const producer = await started.connectProducer();
  const leader = await started.connectLeader();
  const online = (snapshot: ProducerSnapshot) => loaded(snapshot) && snapshot.connections.every((row) => row.connection === 'online');
  await producer.snapshot((snapshot) => online(snapshot) && near(snapshot.position, setup.position ?? 0));
  await leader.snapshot(loaded);

  // Resolves with the first snapshot the producer receives from now on that matches.
  const next = (matches: (snapshot: ProducerSnapshot) => boolean) => {
    const start = producer.received.length;
    return producer.snapshot((snapshot) => producer.received.indexOf(snapshot) >= start && matches(snapshot));
  };
  // Resolves once the producer sees the target's row in that arm state, with that reason.
  const sees = (name: string, arm: Connection['arm'], pause: Connection['pause'] = null) =>
    next((snapshot) => rowOf(snapshot, name)?.arm === arm && rowOf(snapshot, name)?.pause === pause);
  for (const target of targets) {
    const armed = sees(target.name, 'armed');
    producer.send({ kind: 'arm', target: target.name });
    await armed;
  }

  return {
    target: targets[0]!,
    live: started.live,
    producer,
    leader,
    next,
    sees,
    rowOf,
    // The row's lateness for the target, in the last snapshot the producer received.
    lateness: (name = targets[0]!.name) => rowOf(producer.received.at(-1)!, name)!.lateness,
    // The leader's command, once the producer sees the snapshot it gives.
    async lead(command: unknown, gives: (snapshot: ProducerSnapshot) => boolean) {
      const seen = next(gives);
      leader.send(command);
      return seen;
    },
    // The snapshot can reach a page before the OSC reaches the fake Live, so a test that moves Live's
    // playhead after a command waits for Live to hold every message sent to that address so far.
    async liveHas(address: string, count: number) {
      await vi.waitFor(() => expect(started.received(address)).toHaveLength(count));
    },
    // Plays on for that many beats on the fake Live's own clock, and resolves with the snapshot of the
    // playhead where Live then puts it. The server's clock stays where it is.
    async play(beats: number, landsOn: number) {
      const seen = next((snapshot) => near(snapshot.position, landsOn));
      started.live.advance(beats * BEAT_MS);
      return seen;
    },
    // Moves the playhead at once, as a drag at the laptop does.
    async moveTo(beats: number) {
      const seen = next((snapshot) => near(snapshot.position, beats));
      started.live.setPosition(beats);
      await seen;
    },
    // Starts or stops Live at the laptop.
    async setPlaying(playing: boolean) {
      const seen = next((snapshot) => snapshot.playing === playing);
      started.live.setPlaying(playing);
      await seen;
    },
  };
}

export type Armed = Awaited<ReturnType<typeof armedRig>>;
