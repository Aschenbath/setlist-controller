import type { Track } from '../src/fake-live/fake-live.ts';

// A group with two tracks in it, then two single tracks. Live lists a group's tracks right after it.
// Every volume is exact in float32, as OSC carries it.
export const TRACKS: Track[] = [
  { name: 'Drums', grouped: false, volume: 0.75 },
  { name: 'Kick', grouped: true, volume: 0.5 },
  { name: 'Snare', grouped: true, volume: 1 },
  { name: 'Keys', grouped: false, volume: 0.5 },
  { name: 'Bass', grouped: false, volume: 0.25 },
];
// The top-level tracks, by index into TRACKS: the group and the two single tracks.
export const TOP_LEVEL = [0, 3, 4];

export const GET_VOLUME = '/live/track/get/volume';
export const SET_VOLUME = '/live/track/set/volume';
