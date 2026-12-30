import { describe, expect, it, vi } from 'vitest';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import type { Cue } from '../src/server/cues.ts';
import { armedRig, closeAfterEach, near, rig } from './armed-rig.ts';

closeAfterEach();

// One song, as connections.test.ts has it.
const SONG: CuePoint[] = [
  { name: '1 - Intro', time: 0 },
  { name: '1 - Verse', time: 16 },
  { name: '1 - Chorus', time: 32 },
  { name: '1 - End', time: 48 },
];

const cue = (section: number | 'end', name: string, cause: Cue['cause']): Cue => ({ song: 1, title: null, section, name, cause });
const verse = (cause: Cue['cause']) => cue(1, 'Verse', cause);
const chorus = (cause: Cue['cause']) => cue(2, 'Chorus', cause);
const end = (cause: Cue['cause']) => cue('end', 'End', cause);

const JUMP = '/live/song/cue_point/jump';

describe('nothing while stopped', () => {
  it('fires nothing on Stop, nor on a jump or a move while stopped', async () => {
    const { target, lead, moveTo } = await armedRig(SONG, { playing: true, position: 8 });
    await moveTo(16);

    await lead({ kind: 'stop' }, (snapshot) => !snapshot.playing);
    await lead({ kind: 'jump', song: 1, section: 2 }, (snapshot) => near(snapshot.position, 32));
    await moveTo(8);
    await moveTo(16);

    expect(target.cues).toEqual([verse('played-into')]);
  });
});

describe("a song's End", () => {
  it('fires End with the cause jump when Next on the last section lands there', async () => {
    const { target, lead, liveHas, play } = await armedRig(SONG, { playing: true, position: 40 });

    await lead({ kind: 'next' }, (snapshot) => snapshot.jump?.section === 'end');
    await liveHas(JUMP, 1);
    expect(target.cues).toEqual([]);
    // The bar line is beat 44, so Live lands on End, 48, and plays on a beat.
    await play(5, 49);

    expect(target.cues).toEqual([end('jump')]);
  });
});

describe('a jump', () => {
  it('fires nothing on the tap and one cue when Live lands on the next bar line', async () => {
    const { target, lead, liveHas, play } = await armedRig(SONG, { playing: true, position: 0 });

    await lead({ kind: 'jump', song: 1, section: 2 }, (snapshot) => snapshot.jump?.section === 2);
    await liveHas(JUMP, 1);
    expect(target.cues).toEqual([]);
    // The bar line is beat 4, so Live lands on the Chorus, 32, and plays on a beat.
    await play(5, 33);
    await play(4, 37);

    expect(target.cues).toEqual([chorus('jump')]);
  });

  it('to the start of the section playing fires that section again on the bar line', async () => {
    const { target, lead, liveHas, play } = await armedRig(SONG, { playing: true, position: 20 });

    await lead({ kind: 'jump', song: 1, section: 1 }, (snapshot) => snapshot.jump?.section === 1);
    await liveHas(JUMP, 1);
    expect(target.cues).toEqual([]);
    // The bar line is beat 24, so Live lands back on the Verse, 16, and plays on a beat.
    await play(5, 17);

    expect(target.cues).toEqual([verse('jump')]);
  });

  it('fires once when playback enters the target before Live makes the jump', async () => {
    const { target, lead, play, moveTo } = await armedRig(SONG, { playing: true, position: 15.6 });
    // Live never gets this tap, so playback alone carries the playhead into the Verse.
    rig!.live.loseNext(JUMP);

    // A late tap, 0.4 beats before the Verse's bar line, which Live may make on the bar line after.
    await lead({ kind: 'jump', song: 1, section: 1 }, (snapshot) => snapshot.jump?.section === 1);
    await vi.waitFor(() => expect(rig!.live.lost).toHaveLength(1));
    await play(2, 17.6);
    expect(target.cues).toEqual([verse('jump')]);
    // Live makes the jump on the bar line after, back to the Verse's start.
    await play(2, 19.6);
    await moveTo(16.4);
    await play(8, 24.4);

    expect(target.cues).toEqual([verse('jump')]);
    expect(rig!.received(JUMP)).toEqual([]);
  });
});

describe('a loop', () => {
  it("fires the looped section's cue once for every wrap", async () => {
    const { target, lead, play } = await armedRig(SONG, { playing: true, position: 20 });

    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 1);
    await play(12, 16);
    await play(12, 28);
    await play(12, 24);
    await play(12, 20);

    expect(target.cues).toEqual([verse('loop'), verse('loop'), verse('loop')]);
  });

  it('on the last section fires no End as it wraps, even on a report a hair before the wrap', async () => {
    const { target, lead, play, moveTo } = await armedRig(SONG, { playing: true, position: 36 });

    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 2);
    await play(12, 32);
    await moveTo(47.99995);
    await play(2, 34);

    expect(target.cues).toEqual([chorus('loop'), chorus('loop')]);
  });

  it('mid-song fires only the looped section as it wraps on a report on the brace end, or a hair before it', async () => {
    const { target, lead, moveTo } = await armedRig(SONG, { playing: true, position: 20 });

    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 1);
    await moveTo(Math.fround(31.99995));
    await moveTo(16.5);
    await moveTo(32);
    await moveTo(17);

    expect(target.cues).toEqual([verse('loop'), verse('loop')]);
  });
});

// Two songs as the set builder lays out an overlap: song 2's Count Off on song 1's End.
const TWO_SONGS: CuePoint[] = [
  { name: '1 - Count Off (Grace)', time: 0 },
  { name: '1 - Intro', time: 8 },
  { name: '1 - Verse', time: 24 },
  { name: '1 - End', time: 40 },
  { name: '2 - Count Off (Trust)', time: 40 },
  { name: '2 - Intro', time: 48 },
  { name: '2 - Verse', time: 64 },
  { name: '2 - End', time: 80 },
];
const COUNT_OFF_2: Cue = { song: 2, title: 'Trust', section: 0, name: 'Count Off', cause: 'play-from-start' };

describe('Play from start, and a start from the start of a section', () => {
  // Which of the jump and the start Live reports first is unconfirmed. Losing the jump on its way to
  // the fake Live has it start where it sat; the move after stands in for the jump reported late.
  it('fires the Count Off alone while stopped when Live reports the start before the jump', async () => {
    const { target, lead, moveTo, play } = await armedRig(TWO_SONGS, { playing: false, position: 28 });
    rig!.live.loseNext(JUMP);

    await lead({ kind: 'play-from-start', song: 2 }, (snapshot) => snapshot.playing && near(snapshot.position, 28));
    expect(target.cues).toEqual([]);
    await moveTo(40);
    await play(1, 41);

    expect(target.cues).toEqual([COUNT_OFF_2]);
  });

  it('fires the Count Off alone from later in the same song when Live reports the start before the jump', async () => {
    const { target, lead, moveTo, play } = await armedRig(TWO_SONGS, { playing: false, position: 66 });
    rig!.live.loseNext(JUMP);

    await lead({ kind: 'play-from-start', song: 2 }, (snapshot) => snapshot.playing && near(snapshot.position, 66));
    await moveTo(40);
    await play(1, 41);

    expect(target.cues).toEqual([COUNT_OFF_2]);
  });

  it.each([
    { what: 'a Play', command: { kind: 'play' } },
    { what: 'a Count in', command: { kind: 'count-in', song: 2, section: 2 } },
  ])('keeps the cause play-from-start when $what comes before Live reports a start from stopped', async ({ command }) => {
    const { target, live, leader, lead, liveHas, play } = await armedRig(TWO_SONGS, { playing: false, position: 28 });
    live.holdReplies();

    leader.send({ kind: 'play-from-start', song: 2 });
    await liveHas('/live/song/start_playing', 1);
    leader.send(command);
    // The server handles one connection's commands in order, so this snapshot comes after the press.
    await lead({ kind: 'set-safe-mode', enabled: false }, (snapshot) => !snapshot.safeMode);
    live.releaseReplies();
    await play(1, 41);

    expect(target.cues).toEqual([COUNT_OFF_2]);
  });

  it('keeps the cause play-from-start when a Play the server ignores comes while the jump waits', async () => {
    const { target, lead, leader, liveHas, play } = await armedRig(TWO_SONGS, { playing: true, position: 28 });

    await lead({ kind: 'set-safe-mode', enabled: false }, (snapshot) => !snapshot.safeMode);
    await lead({ kind: 'play-from-start', song: 2 }, (snapshot) => snapshot.jump?.song === 2);
    await liveHas(JUMP, 1);
    leader.send({ kind: 'play' });
    // The server handles one connection's commands in order, so this snapshot comes after the Play.
    await lead({ kind: 'set-safe-mode', enabled: true }, (snapshot) => snapshot.safeMode);
    await play(5, 41);
    await play(4, 45);

    expect(target.cues).toEqual([COUNT_OFF_2]);
  });

  // Which of the playhead moving on and the start Live reports first is unconfirmed. The move while
  // still stopped stands in for Live reporting the playhead it has already played on.
  it('fires the section Live started on when Live reports the playhead moving on before the start', async () => {
    const { target, moveTo, setPlaying, play } = await armedRig(TWO_SONGS, { playing: false, position: 48 });

    await moveTo(48.1);
    await setPlaying(true);
    await play(0.4, 48.5);

    expect(target.cues).toEqual([{ song: 2, title: 'Trust', section: 1, name: 'Intro', cause: 'played-into' }]);
  });

  it('fires nothing for a start mid-section, until the next section', async () => {
    const { target, setPlaying, play } = await armedRig(SONG, { playing: false, position: 20 });

    await setPlaying(true);
    expect(target.cues).toEqual([]);
    await play(12, 32);

    expect(target.cues).toEqual([chorus('played-into')]);
  });
});

// Three songs as the set builder lays them out: song 1 overlaps into song 2, song 2 pads into song 3,
// and song 3, last, has its own pad, faded out after Pad Out.
const BUILT_SET: CuePoint[] = [
  { name: '1 - Count Off (Grace)', time: 0 },
  { name: '1 - Intro', time: 8 },
  { name: '1 - Verse', time: 24 },
  { name: '1 - End', time: 40 },
  { name: '2 - Count Off (Trust)', time: 40 },
  { name: '2 - Intro', time: 48 },
  { name: '2 - Ending', time: 64 },
  { name: '2 - Pad', time: 72 },
  { name: '2 - End', time: 88 },
  { name: '3 - Count Off (Goodness)', time: 88 },
  { name: '3 - Intro', time: 96 },
  { name: '3 - Ending', time: 112 },
  { name: '3 - Pad', time: 120 },
  { name: '3 - Pad Out', time: 136 },
  { name: '3 - End', time: 152 },
];

describe('a built set', () => {
  it('fires Count Off, Pad and Pad Out as sections, and each End, in the order they play', async () => {
    const { target, setPlaying, play } = await armedRig(BUILT_SET, { playing: false, position: 0 });

    await setPlaying(true);
    for (let at = 4; at <= 152; at += 4) await play(4, at);

    const played = (song: number, title: string | null, sections: string[]) => [
      ...sections.map((name, section): Cue => ({ song, title, section, name, cause: 'played-into' })),
      { song, title, section: 'end', name: 'End', cause: 'played-into' } satisfies Cue,
    ];
    expect(target.cues).toEqual([
      ...played(1, 'Grace', ['Count Off', 'Intro', 'Verse']),
      ...played(2, 'Trust', ['Count Off', 'Intro', 'Ending', 'Pad']),
      ...played(3, 'Goodness', ['Count Off', 'Intro', 'Ending', 'Pad', 'Pad Out']),
    ]);
  });
});
