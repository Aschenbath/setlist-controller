import type { CuePoint } from '../src/fake-live/fake-live.ts';

// The sets the count-in tests share, with the section and cue indexes they press and expect.

// Song 1 in 4/4 opens on a Count Off of 2 bars, and ends on a Pad before its End. Song 2 has no Count
// Off. Listed in time order, so a cue's index is its place in the list.
export const SET: CuePoint[] = [
  { name: '1 - Count Off', time: 0 },
  { name: '1 - Intro', time: 8 },
  { name: '1 - Verse', time: 24 },
  { name: '1 - Bridge', time: 40 },
  { name: '1 - Pad', time: 48 },
  { name: '1 - End', time: 56 },
  { name: '2 - Intro', time: 64 },
  { name: '2 - Verse', time: 72 },
  { name: '2 - End', time: 80 },
];
export const COUNT_OFF = 0;
export const INTRO = 1;
export const VERSE = 2;
export const BRIDGE = 3;
export const PAD = 4;
export const COUNT_OFF_CUE = 0;
export const INTRO_CUE = 1;
export const VERSE_CUE = 2;
export const BRIDGE_CUE = 3;
// Song 2's Verse, the cue a barrier jumps to.
export const SONG_2_VERSE_CUE = 7;

// Song 2's Count Off sits on song 1's End, as an overlap builds it.
export const OVERLAP_SET: CuePoint[] = [
  { name: '1 - Intro', time: 0 },
  { name: '1 - End', time: 16 },
  { name: '2 - Count Off', time: 16 },
  { name: '2 - Intro', time: 24 },
  { name: '2 - Verse', time: 32 },
  { name: '2 - Bridge', time: 40 },
  { name: '2 - End', time: 56 },
];
