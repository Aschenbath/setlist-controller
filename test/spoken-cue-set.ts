import type { CuePoint, Track } from '../src/fake-live/fake-live.ts';

// The set and the tracks the spoken cue tests and the guide mute tests share.

// Two songs in 4/4 at 120 BPM, in time order, so a cue's index is its place in the list. Song 1's
// Tag is one bar.
export const SET: CuePoint[] = [
  { name: '1 - Count Off (Song One)', time: 0 },
  { name: '1 - Intro', time: 8 },
  { name: '1 - Verse', time: 16 },
  { name: '1 - Chorus', time: 32 },
  { name: '1 - Bridge', time: 48 },
  { name: '1 - Tag', time: 56 },
  { name: '1 - Pad', time: 60 },
  { name: '1 - End', time: 64 },
  { name: '2 - Count Off (Song Two)', time: 72 },
  { name: '2 - Intro', time: 80 },
  { name: '2 - Verse', time: 88 },
  { name: '2 - End', time: 104 },
];
// Sections of song 1, by index into its sections.
export const COUNT_OFF = 0;
export const VERSE = 2;
export const CHORUS = 3;
export const BRIDGE = 4;
export const TAG = 5;
export const PAD = 6;

// GUIDE first, the click second, CUES third, as in Live's list.
export const GUIDE = 0;
export const CLICK = 1;
export const CUES = 2;
export const TRACKS: Track[] = [
  { name: 'GUIDE', grouped: false, volume: 1 },
  { name: 'MT CLICK', grouped: false, volume: 1 },
  { name: 'CUES', grouped: false, volume: 1 },
];
export const NO_CUES_TRACKS: Track[] = TRACKS.slice(0, 2);
