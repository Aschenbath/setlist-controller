import type { ProducerSnapshot, Snapshot } from '../src/shared/snapshot.ts';

// The snapshot a page test starts from: Live connected and stopped on a set of one song, on mains power, with nothing
// waiting, looping or fading. A test names the fields it is about.
export function snapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    live: 'connected',
    set: { songs: [{ number: 1, title: 'Song 1', sections: [{ name: 'Intro', time: 0, end: 16, cue: 0 }], end: 16, endCue: 1 }], warnings: [] },
    playing: false,
    position: 0,
    now: null,
    jump: null,
    countIn: false,
    starting: false,
    endToggles: { 1: 'stop' },
    loop: null,
    safeMode: true,
    metronome: true,
    fade: null,
    chartRevision: 1,
    songMeters: { 1: 4 },
    songTimings: {},
    power: { source: 'ac', percent: 100 },
    cuesTrack: 'found',
    ...overrides,
  };
}

// The same for the producer page, whose snapshot also holds the connections, the devices and the messages.
export function producerSnapshot(overrides: Partial<ProducerSnapshot> = {}): ProducerSnapshot {
  return { ...snapshot(overrides), connections: [], connectionProblems: [], devices: [], activeMessages: [], ...overrides };
}
