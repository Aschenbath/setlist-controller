import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import { LOOP_REPORT_MS } from '../src/server/playback-controller.ts';
import type { ProducerSnapshot } from '../src/shared/snapshot.ts';
import { startFakeProPresenter } from './fake-propresenter.ts';
import { ANCIENT_GATES, armedRig, BEAT_MS, CLEAR, closeAfterEach, CUE_PATH, HOLY_FOREVER, JUMP, latenessLines, near, newFolder, NEXT, NOVEMBER_8, NOVEMBER_8_CUE_POINTS, PAST_WINDOW_MS, POLL_MS, pro, proRow, rig, setPro, setRig, SHORT_VERSE_3, SLIDES_CUE_POINTS, trigger, WORTHY_OF_IT_ALL } from './propresenter-harness.ts';

// The ProPresenter target (test/propresenter-harness.ts): the lyric lead.

closeAfterEach();

// The lyric lead: with leadBeats left out of ProPresenter's section, 2, each slide change goes up 2
// beats before its beat while Live plays forward, timed on the server's clock from Live's last report
// of the playhead and its tempo. The fake Live's advance moves only the playhead; the server's clock
// moves only by the test's hand, so a slide sent early is one the server's clock sent.
describe('the lyric lead', () => {
  async function leadRig(position: number, { cuePoints = SLIDES_CUE_POINTS, latenessLog, leadBeats = 'default' }: { cuePoints?: CuePoint[]; latenessLog?: { path: string }; leadBeats?: number | 'default' } = {}) {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const started = await armedRig({ position, playlist: NOVEMBER_8.id, cuePoints, latenessLog, leadBeats });
    return {
      ...started,
      // Moves the server's clock on to `ms` after the clock time it read at `from`.
      async clockTo(from: number, ms: number) {
        await rig!.advanceConnected(from + ms - rig!.clock.now());
      },
    };
  }

  it("sends Ancient Gates Verse 1's second slide 2 beats before its bar at 95 BPM, and not again on the bar", async () => {
    const { next, triggers, clockTo } = await leadRig(8);
    const beatMs = 60_000 / 95;
    const playAt95 = async (beats: number, landsOn: number) => {
      const seen = next((snapshot) => near(snapshot.position, landsOn));
      rig!.live.advance(beats * beatMs);
      await seen;
    };
    rig!.live.setTempo(95);
    await playAt95(8, 16);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);

    // Verse 1's change is on beat 32, its bar 5; 2 beats before it is beat 30, 14 beats after the
    // report at 16.
    await clockTo(reported, 14 * beatMs - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await clockTo(reported, 14 * beatMs);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await playAt95(16.5, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's first slide 2 beats before the section start when the playhead plays into it, and not again on its downbeat", async () => {
    const { play, triggers, clockTo } = await leadRig(8);
    await play(4, 12);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([]);

    // Verse 1 starts on beat 16; 2 beats before it is beat 14, 2 beats after the report at 12.
    await clockTo(reported, 2 * BEAT_MS - 1);
    expect(await triggers()).toEqual([]);
    await clockTo(reported, 2 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await play(4.5, 16.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
  });

  it("sends the Turnaround's clear on its downbeat, never early, after Verse 1's change went early", async () => {
    const { play, sent, clockTo } = await leadRig(12, { cuePoints: NOVEMBER_8_CUE_POINTS });
    await play(4, 16);
    const reported = rig!.clock.now();
    // Verse 1, from 16 to 24, changes on 20, sent on 18.
    await clockTo(reported, 2 * BEAT_MS);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    // Past 22, 2 beats before the Turnaround's downbeat at 24, and on to the Interlude's at 32.
    await clockTo(reported, 16 * BEAT_MS);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await play(8.5, 24.5);

    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), CLEAR]);
  });

  // A clear shorter than the lead: Ancient Gates' Verse 1 from 16 to 24 (changes on 20), a 1-beat
  // Turnaround on 24 that clears, then Verse 2 on 25.
  const SHORT_TURNAROUND: CuePoint[] = [
    { name: '1 - Intro (Ancient Gates)', time: 0 },
    { name: '1 - Verse 1', time: 16 },
    { name: '1 - Turnaround', time: 24 },
    { name: '1 - Verse 2', time: 25 },
    { name: '1 - End', time: 57 },
  ];

  it("keeps Verse 2's first slide up after a 1-beat Turnaround's clear, never sending it before the clear's downbeat", async () => {
    const { play, sent, clockTo } = await leadRig(12, { cuePoints: SHORT_TURNAROUND });
    await play(4, 16);
    const reported = rig!.clock.now();
    // Verse 1's change goes on 18. Verse 2's first slide, on 25, would go 2 beats before it, on 23,
    // before the Turnaround's downbeat on 24: it waits for the clear.
    await clockTo(reported, 8 * BEAT_MS);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    // The Turnaround's clear on its report, and Verse 2's first slide at once after it.
    await play(8.5, 24.5);
    await play(1, 25.5);

    expect((await sent()).at(-1)).toBe(trigger(ANCIENT_GATES, 3));
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), CLEAR, trigger(ANCIENT_GATES, 3)]);
  });

  it("brings back Verse 1's first slide only after a 1-beat Turnaround's clear inside the brace, never before its downbeat", async () => {
    const { next, play, sent, clockTo } = await leadRig(12, { cuePoints: SHORT_TURNAROUND });
    await play(4, 16);
    const reported = rig!.clock.now();
    // A brace set by hand over Verse 1 and the Turnaround, from 16 to the wrap on 25.
    const on = next((snapshot) => snapshot.loop !== null);
    rig!.live.setLoop({ on: true, start: 16, length: 9 });
    await on;
    // Verse 1's change goes on 18. The wrap's slide, Verse 1's first, would go 2 beats before the wrap,
    // on 23, before the Turnaround's downbeat on 24: it waits for the clear.
    await clockTo(reported, 8 * BEAT_MS);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await play(8.5, 24.5);

    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), CLEAR, trigger(ANCIENT_GATES, 1)]);
  });

  it("never sends a change scheduled early once the leader's Stop goes, even before Live reports the stop", async () => {
    const { leader, next, play, triggers, clockTo } = await leadRig(8);
    await play(4, 12);
    const reported = rig!.clock.now();

    // Verse 1's first slide, on 16, goes on 14, 2 beats after the report at 12. Live's replies wait,
    // so the server still has Live playing when the time comes.
    rig!.live.holdReplies();
    leader.send({ kind: 'stop' });
    await vi.waitFor(() => expect(rig!.received('/live/song/stop_playing')).toHaveLength(1), { interval: 5 });
    await clockTo(reported, 2 * BEAT_MS + 100);
    expect(await triggers()).toEqual([]);
    const stopped = next((snapshot) => !snapshot.playing);
    rig!.live.releaseReplies();
    await stopped;

    expect(await triggers()).toEqual([]);
  });

  it("never sends a change scheduled early once a jump is tapped, and the landing sends the target's own slide", async () => {
    const { lead, play, triggers, clockTo } = await leadRig(8);
    await play(2.5, 10.5);
    const reported = rig!.clock.now();

    // Verse 1's first slide, on 16, would go on 14. The bar line after 10.5 is 12, where Live lands
    // the jump on Verse 2, at 48.
    await lead({ kind: 'jump', song: 1, section: 2 }, (snapshot) => snapshot.jump?.section === 2);
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await clockTo(reported, 3.5 * BEAT_MS + 100);
    expect(await triggers()).toEqual([]);
    await play(2, 48.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 3)]);
  });

  // A landing inside a change's lead shows that change's slide at once (setlist-controller#315).
  it("sends only a 2-bar Verse 3's second slide when a jump lands inside its lead, then its third on time, and neither again on their beats", async () => {
    const { lead, play, sent, clockTo } = await leadRig(104, { cuePoints: SHORT_VERSE_3 });
    await play(0.5, 104.5);
    const before = (await sent()).length;

    // The bar line after 104.5 is 108, where Live lands the jump on Verse 3, at 112. Its slides go on
    // 112, 115 and 117; the landing's report, at 113.5, is past 113, where the second goes early.
    await lead({ kind: 'jump', song: 1, section: 4 }, (snapshot) => snapshot.jump?.section === 4);
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(5, 113.5);
    const reported = rig!.clock.now();
    expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 8)]);

    // The third, on 117, goes on 115, 1.5 beats after the landing's report.
    await clockTo(reported, 1.5 * BEAT_MS - 1);
    expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 8)]);
    await clockTo(reported, 1.5 * BEAT_MS);
    expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
    await play(2, 115.5);
    await play(2, 117.5);

    expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it('drops a change scheduled early that comes due while ProPresenter is paused by hand, and sends it on no beat after', async () => {
    const { clock, play, row, triggers, clockTo } = await leadRig(8);
    await pro!.streaming();
    await play(8, 16);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);

    // Verse 2's first slide, pressed by hand, past the adapter's window.
    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(ANCIENT_GATES, 3);
    await row((row) => row.arm === 'paused');
    // Verse 1's change on 32 comes due on 30, then the playhead plays across 32.
    await clockTo(reported, 14 * BEAT_MS + 100);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await play(16.5, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
  });

  it('sends nothing early with a leadBeats of 0, and the change on the report that plays across its beat', async () => {
    const { play, triggers, clockTo } = await leadRig(8, { leadBeats: 0 });
    await play(8, 16);
    const reported = rig!.clock.now();

    await clockTo(reported, 16 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await play(16.5, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it('logs a change sent early as on time against its beat less the lead, and a slide sent on its beat as the lead late', async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const { play, triggers, clockTo } = await leadRig(8, { latenessLog: { path } });
    // Played into on Verse 1's downbeat: no report came the lead before it, so it goes on the beat,
    // 2 beats late.
    await play(8, 16);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await clockTo(reported, 14 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    await rig!.close();
    setRig(undefined);
    expect(await latenessLines(path)).toEqual([
      { target: 'propresenter', song: 1, title: 'Ancient Gates', section: 'Verse 1', cause: 'played-into', slide: 1, lateMs: 1000, actedMs: 1000 },
      { target: 'propresenter', song: 1, title: 'Ancient Gates', section: 'Verse 1', cause: 'played-into', slide: 2, lateMs: 0, actedMs: 0 },
    ]);
  });

  it("never sends a slide again, nor goes back to one, when the lead sends a 2-bar Verse 3's next change before the playhead plays across the one before", async () => {
    const { play, triggers, clockTo } = await leadRig(104, { cuePoints: SHORT_VERSE_3 });
    await play(8, 112);
    const reported = rig!.clock.now();
    // Verse 3's slides go on 112, 115 and 117: the change on 115 goes on 113, and the one on 117 on
    // 115, before a report shows the playhead across 115.
    await clockTo(reported, 3 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
    await play(3.25, 115.25);
    await play(2, 117.25);
    await play(2, 119.25);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it("never sends a change again on its beat when Live's report from just before its send time arrives after it", async () => {
    const { play, triggers, clockTo } = await leadRig(8);
    await play(12, 20);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);

    // Verse 1's change on 32 goes on 30, 10 beats after the report at 20. Live reports 29.98 10 ms
    // before that time; its report of 29.99, taken before the change went, arrives after it.
    await clockTo(reported, 10 * BEAT_MS - 10);
    await play(9.98, 29.98);
    await clockTo(reported, 10 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await play(0.01, 29.99);
    await play(2.06, 32.05);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's slide when the playhead is dragged back into Verse 1 after Verse 2's change went early", async () => {
    const { next, play, triggers, clockTo } = await leadRig(40);
    await play(8, 48);
    const reported = rig!.clock.now();
    // Verse 2's change on 64 goes on 62, 14 beats after the report at 48.
    await clockTo(reported, 14 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 3), trigger(ANCIENT_GATES, 4)]);

    // Verse 1 bar 6, past its change at bar 5.
    const moved = next((snapshot) => near(snapshot.position, 36));
    rig!.live.setPosition(36);
    await moved;

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 3), trigger(ANCIENT_GATES, 4), trigger(ANCIENT_GATES, 2)]);
  });

  it('never sends a change sent early again on its beat after a jump request the controller refuses', async () => {
    const { leader, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    const reported = rig!.clock.now();
    await clockTo(reported, 14 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    // Count in is refused while Live plays, and a jump to a song not in the set is refused.
    leader.send({ kind: 'count-in', song: 1, section: 0 });
    leader.send({ kind: 'jump', song: 99, section: 0 });
    await leader.flush();
    await play(16.5, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it('sends the slide that went early on Fire again before its beat, and not again on the beat', async () => {
    const { producer, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    const reported = rig!.clock.now();
    // Verse 1's change on 32 goes on 30; the playhead is then on 31, before it.
    await clockTo(reported, 14 * BEAT_MS);
    await play(15, 31);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    producer.send({ kind: 'fire-again', target: 'propresenter' });
    await vi.waitFor(() => expect(pro!.triggers()).toHaveLength(3), { interval: 5 });
    await play(1.5, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 2)]);
  });

  // Parked within the lead before a change, then Live's song time moving on before its report of the
  // start, as a start may come: the start goes from where it was parked, and the change goes at once.
  async function startAfterMovingOn(parkedAt: number, movedTo: number) {
    const rigged = await leadRig(parkedAt - 10);
    const { next } = rigged;
    const stopped = next((snapshot) => !snapshot.playing);
    rig!.live.setPlaying(false);
    await stopped;
    const parked = next((snapshot) => near(snapshot.position, parkedAt));
    rig!.live.setPosition(parkedAt);
    await parked;
    const movedOn = next((snapshot) => near(snapshot.position, movedTo));
    rig!.live.setPosition(movedTo);
    await movedOn;
    const started = next((snapshot) => snapshot.playing);
    rig!.live.setPlaying(true);
    await started;
    return rigged;
  }

  it("never sends Verse 1's change again on its beat when Live starts within the lead before it and reports the playhead moving on first", async () => {
    const { play, triggers } = await startAfterMovingOn(30.5, 30.8);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await play(0.4, 31.2);
    await play(1.3, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("never sends Verse 1's first slide again on its downbeat when Live starts within the lead before it and reports the playhead moving on first", async () => {
    const { play, triggers } = await startAfterMovingOn(14.5, 14.8);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 0), trigger(ANCIENT_GATES, 1)]);
    await play(0.4, 15.2);
    await play(1.3, 16.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 0), trigger(ANCIENT_GATES, 1)]);
  });

  // Plays from 72 into Ancient Gates' Chorus 1, from 80 to 112, whose slides 5 and 6 go on 80 and 96,
  // and turns the loop on over it.
  async function loopChorus() {
    const rigged = await leadRig(72);
    await rigged.play(8, 80);
    await rigged.lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
    return rigged;
  }

  it("brings Chorus 1's first slide back 2 beats before each wrap of its loop, and never sends Verse 3's", async () => {
    const { play, triggers, clockTo } = await loopChorus();
    await play(24, 104);
    let reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);

    // The loop wraps on 112; 2 beats before it is 110, 6 beats after the report at 104.
    await clockTo(reported, 6 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);
    await clockTo(reported, 6 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);
    // A report between the send and the wrap, then across the wrap to half a beat into the Chorus.
    await play(7, 111);
    await play(1.5, 80.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);

    // A second time round.
    await play(23.5, 104);
    reported = rig!.clock.now();
    await clockTo(reported, 6 * BEAT_MS);
    await play(8.5, 80.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);
  });

  // Holy Forever after Ancient Gates, which has no End, so its Verse 1 runs on with no known end past
  // every later beat: plays from 64 into Holy Forever's Chorus 1, from 72 to 104, turns the loop on,
  // plays to 4 beats before the brace's end, and gives the slides ProPresenter got from 2 beats on,
  // when the wrap's slide goes.
  async function loopAfterSongWithNoEnd(loopOn: (rigged: Awaited<ReturnType<typeof leadRig>>) => Promise<void>, braceEnd: number) {
    const rigged = await leadRig(64, {
      cuePoints: [
        { name: '1 - Intro (Ancient Gates)', time: 0 },
        { name: '1 - Verse 1', time: 16 },
        { name: '2 - Intro (Holy Forever)', time: 48 },
        { name: '2 - Verse 1', time: 56 },
        { name: '2 - Chorus 1', time: 72 },
        { name: '2 - End', time: 104 },
      ],
    });
    const { play, triggers, clockTo } = rigged;
    await play(8, 72);
    await loopOn(rigged);
    await play(braceEnd - 4 - 72, braceEnd - 4);
    const before = await triggers();
    await clockTo(rig!.clock.now(), 2 * BEAT_MS);
    return (await triggers()).slice(before.length);
  }

  it("brings back the looped Chorus 1's first slide before the wrap, never the slide of an earlier song with no End", async () => {
    const sent = await loopAfterSongWithNoEnd(({ lead }) => lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 2), 104);

    expect(sent).toEqual([trigger(HOLY_FOREVER, 9)]);
  });

  it("brings back the slide a brace set by hand inside Chorus 1 starts on before the wrap, never the slide of an earlier song with no End", async () => {
    const sent = await loopAfterSongWithNoEnd(async ({ next }) => {
      const on = next((snapshot) => snapshot.loop !== null);
      rig!.live.setLoop({ on: true, start: 88, length: 8 });
      await on;
    }, 96);

    // Chorus 1's second slide goes on 88, 16 beats into it.
    expect(sent).toEqual([trigger(HOLY_FOREVER, 10)]);
  });

  it("sends Verse 3's first slide once, 2 beats before the wrap of a brace set by hand inside it, and not again on the wrap", async () => {
    const { next, play, triggers, clockTo } = await leadRig(104);
    await play(8, 112);
    // A brace from 120 to 128, which matches no section: Verse 3's slides change on 124 and 132.
    const on = next((snapshot) => snapshot.loop !== null);
    rig!.live.setLoop({ on: true, start: 120, length: 8 });
    await on;
    await play(12, 124);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);

    // The wrap on 128 brings back the slide on 120, Verse 3's first, on 126, 2 beats after the report.
    await clockTo(rig!.clock.now(), 2 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 7)]);
    await play(4.5, 120.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 7)]);
  });

  // Turns the loop off with the wrap's change waiting, then plays on across 112 into Verse 3.
  async function loopOffBeforeWrap(off: (rigged: Awaited<ReturnType<typeof loopChorus>>) => Promise<void>) {
    const rigged = await loopChorus();
    const { play, triggers, clockTo } = rigged;
    await play(24, 104);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);

    await off(rigged);
    // Verse 3's first slide, on 112, goes on 110, 6 beats after the report at 104.
    await clockTo(reported, 6 * BEAT_MS + 100);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
    await play(8.5, 112.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
  }

  it("never sends the wrap's slide when the leader turns the loop off before the wrap, and sends Verse 3's first slide the lead early", async () => {
    await loopOffBeforeWrap(({ lead }) => lead({ kind: 'loop' }, (snapshot) => snapshot.loop === null));
  });

  it("never sends the wrap's slide when the loop is turned off at the laptop before the wrap, and sends Verse 3's first slide the lead early", async () => {
    await loopOffBeforeWrap(async ({ next }) => {
      const off = next((snapshot) => snapshot.loop === null);
      rig!.live.setLoop({ on: false });
      await off;
    });
  });

  // The leader's Loop press inside the lead of Chorus 1's end, with Live's report of the loop arriving
  // after the send time of Verse 3's first slide, on 110, which is the wrap's send time too.
  it("never sends Verse 3's first slide when the leader presses Loop half a beat before its send time and Live reports the loop after it, and brings Chorus 1's back on time", async () => {
    const { leader, next, play, triggers, clockTo } = await leadRig(72);
    await play(8, 80);
    await play(24, 104);
    await play(5.5, 109.5);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);

    // The press at 109.5; Live's report of the loop comes 600 ms later, past 110.
    rig!.live.holdReplies();
    leader.send({ kind: 'loop' });
    await vi.waitFor(() => expect(rig!.received('/live/song/set/loop')).toHaveLength(1), { interval: 5 });
    await clockTo(reported, 0.5 * BEAT_MS + 350);
    // The press scheduled the wrap's slide at once, so it went on 110, with Live's report still held.
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);
    const looped = next((snapshot) => snapshot.loop?.section?.section === 3);
    rig!.live.releaseReplies();
    await looped;
    await play(3, 80.5);

    expect(await triggers()).not.toContain(trigger(ANCIENT_GATES, 7));
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);
  });

  // The leader's Loop press in Chorus 1's last fraction of a beat, after Verse 3's first slide went
  // early: the press sends the wrap's slide over it, and Live, its playhead already past 112 when the
  // loop reaches it, plays on into Verse 3 without wrapping.
  it("sends Verse 3's first slide back on its downbeat when the leader's Loop press reaches Live after its playhead passed Chorus 1's end", async () => {
    const { leader, next, play, triggers, clockTo } = await leadRig(72);
    await play(8, 80);
    await play(24, 104);
    let reported = rig!.clock.now();
    await clockTo(reported, 6 * BEAT_MS + 100);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
    await play(7.8, 111.8);
    reported = rig!.clock.now();
    await clockTo(reported, 0.1 * BEAT_MS);

    // Live plays on to 112.05 with its reports held, then takes the press there.
    rig!.live.holdReplies();
    rig!.live.advance(0.25 * BEAT_MS);
    leader.send({ kind: 'loop' });
    await vi.waitFor(() => expect(rig!.received('/live/song/set/loop')).toHaveLength(1), { interval: 5 });
    // The press braces Chorus 1 from the report at 111.8, so the wrap's slide went at once.
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5)]);
    const looped = next((snapshot) => snapshot.loop?.section?.section === 3);
    rig!.live.releaseReplies();
    await looped;
    await play(0.45, 112.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 7)]);
  });

  // The mirror: the leader turns Chorus 1's loop off inside the lead of the wrap, with Live's report
  // of the loop off arriving after the wrap's send time, on 110.
  it("never sends the wrap's slide when the leader turns the loop off half a beat before its send time and Live reports it after, and sends Verse 3's first slide", async () => {
    const { leader, next, play, triggers, clockTo } = await loopChorus();
    await play(24, 104);
    await play(5.5, 109.5);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);

    rig!.live.holdReplies();
    leader.send({ kind: 'loop' });
    await vi.waitFor(() => expect(rig!.received('/live/song/set/loop')).toHaveLength(2), { interval: 5 });
    await clockTo(reported, 0.5 * BEAT_MS + 350);
    // The press scheduled Verse 3's first slide at once, so it went on 110, with Live's report held.
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
    const off = next((snapshot) => snapshot.loop === null);
    rig!.live.releaseReplies();
    await off;
    await play(3, 112.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
  });

  // The leader's Loop press at 104 that never reaches Live: the wrap's slide waits for the loop asked
  // for until the controller forgets it, and the next report schedules Verse 3's on Live's own loop.
  it("sends Verse 3's first slide, not the wrap's, when the leader's Loop press never reaches Live", async () => {
    const { leader, play, triggers, clockTo } = await leadRig(72);
    await play(8, 80);
    await play(24, 104);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);

    rig!.live.loseNext('/live/song/set/loop');
    leader.send({ kind: 'loop' });
    await vi.waitFor(() => expect(rig!.live.lost.map(({ address }) => address)).toEqual(['/live/song/set/loop']), { interval: 5 });
    await rig!.advanceConnected(LOOP_REPORT_MS);
    // A report at 106, past the controller's wait for the loop; Verse 3's first slide, on 112, goes on
    // 110, 4 beats after it.
    await play(2, 106);
    const reported = rig!.clock.now();
    await clockTo(reported, 4 * BEAT_MS + 100);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
    await play(6.5, 112.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
  });

  it("sends Verse 3's first slide at once when the loop is turned off after the wrap's slide went early, and not again on its downbeat", async () => {
    const { lead, play, triggers, clockTo } = await loopChorus();
    await play(24, 104);
    await clockTo(rig!.clock.now(), 6 * BEAT_MS);
    await play(7, 111);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);

    // 111 is past 110, Verse 3's send time, and before its downbeat on 112.
    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop === null);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 7)]);
    await play(1.5, 112.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 7)]);
  });

  it("brings Chorus 1's first slide back at once when the loop goes on after Verse 3's first slide went early, and sends no later slide", async () => {
    const { lead, play, triggers, clockTo } = await leadRig(72);
    await play(8, 80);
    await play(24, 104);
    // Verse 3's first slide, on 112, goes on 110, 6 beats after the report at 104.
    await clockTo(rig!.clock.now(), 6 * BEAT_MS);
    await play(7, 111);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);

    // 111 is past 110, the wrap's send time, and before the wrap on 112.
    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5)]);
    await play(1.5, 80.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5)]);
  });

  it("never sends Chorus 1's second slide again when the loop goes on over Chorus 1 after that slide went early", async () => {
    const { lead, play, triggers } = await leadRig(72);
    await play(8, 80);
    await play(15.5, 95.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);

    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);
    await play(1, 96.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);
  });

  it("never sends Verse 3's first slide again when Live reports a loop of no length ahead of the playhead after that slide went early", async () => {
    const { next, play, triggers, clockTo } = await leadRig(72);
    await play(8, 80);
    await play(24, 104);
    await clockTo(rig!.clock.now(), 6 * BEAT_MS);
    await play(7, 111);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);

    const on = next((snapshot) => snapshot.loop !== null);
    rig!.live.setLoop({ on: true, start: 111.5, length: 0 });
    await on;
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
  });

  it("never sends Verse 3's first slide again when a brace behind the playhead is set by hand after that slide went early", async () => {
    const { next, play, triggers, clockTo } = await leadRig(72);
    await play(8, 80);
    await play(24, 104);
    await clockTo(rig!.clock.now(), 6 * BEAT_MS);
    await play(7, 111);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);

    const on = next((snapshot) => snapshot.loop !== null);
    rig!.live.setLoop({ on: true, start: 80, length: 8 });
    await on;
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
    await play(1.5, 112.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7)]);
  });

  // Verse 1's change on 32 waits for 30, 14 beats after a report at 16, when the leader fades out.
  async function fadeOutBeforeChange() {
    const rigged = await leadRig(8);
    const { leader, play, row, triggers } = rigged;
    await play(8, 16);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    leader.send({ kind: 'fade-out' });
    await row((row) => row.arm === 'paused' && row.pause === 'fade-out');
    return { ...rigged, reported };
  }

  it("never sends a change waiting when the leader fades out before it is due, though the producer arms ProPresenter again before then", async () => {
    const { producer, row, triggers, clockTo, reported } = await fadeOutBeforeChange();
    producer.send({ kind: 'arm', target: 'propresenter' });
    await row((row) => row.arm === 'armed');
    await clockTo(reported, 14 * BEAT_MS + 100);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
  });

  it('never sends a change waiting when the leader fades out before it is due', async () => {
    const { triggers, clockTo, reported } = await fadeOutBeforeChange();
    await clockTo(reported, 14 * BEAT_MS + 100);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
  });

  // Moves the playhead to that beat while Live plays, as a drag at the laptop does.
  async function drag(next: (gives: (snapshot: ProducerSnapshot) => boolean) => Promise<unknown>, to: number) {
    const dragged = next((snapshot) => near(snapshot.position, to));
    rig!.live.setPosition(to);
    await dragged;
  }

  it("sends Verse 1's change 2 beats before its beat as predicted from a drag forward, not from the report before it", async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    // Verse 1's change on 32 waits for 30, 14 beats after the report at 16; a drag to 24 puts 30 at
    // 6 beats after it.
    await clockTo(rig!.clock.now(), BEAT_MS);
    const dragged = rig!.clock.now();
    await drag(next, 24);

    await clockTo(dragged, 6 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await clockTo(dragged, 6 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's change 2 beats before its beat as predicted from a drag back, and nothing at the time predicted before it", async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    await clockTo(rig!.clock.now(), 8 * BEAT_MS);
    await play(8, 24);
    // From the report at 24, Verse 1's change on 32 waits for 30, 6 beats on; a drag back to 18 puts
    // 30 at 12 beats after it.
    const dragged = rig!.clock.now();
    await drag(next, 18);

    await clockTo(dragged, 12 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await clockTo(dragged, 12 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("keeps Verse 1's change where it was predicted when a report moves the prediction by less than a beat", async () => {
    const { play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    const reported = rig!.clock.now();
    // Half a beat on at the same clock time: 30 would come 13.5 beats after it, not 14.
    await play(0.5, 16.5);

    await clockTo(reported, 14 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await clockTo(reported, 14 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's change 2 beats before its beat at the tempo Live reports after the change was scheduled", async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    const reported = rig!.clock.now();
    // At 60 BPM, a report a quarter of a beat on at the same clock time puts 30 at 13.75 seconds after
    // it, where 120 BPM put it 7 seconds after the report at 16.
    rig!.live.setTempo(60);
    const slower = next((snapshot) => near(snapshot.position, 16.25));
    rig!.live.advance(250);
    await slower;

    await clockTo(reported, 14 * BEAT_MS + 100);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await clockTo(reported, 13_750 - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await clockTo(reported, 13_750);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's change once when the playhead is dragged back just before its send time", async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    const reported = rig!.clock.now();
    await clockTo(reported, 13.9 * BEAT_MS);
    await play(13.9, 29.9);
    await drag(next, 18);
    await clockTo(reported, 14 * BEAT_MS);
    await play(0.1, 18.1);
    await play(14.4, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's first slide on a drag back after its second slide's beat, and its second slide again 2 beats before its beat as predicted from the drag", async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    // Verse 1's change on 32 goes on 30, 14 beats after the report at 16.
    await clockTo(rig!.clock.now(), 14 * BEAT_MS);
    await play(18, 34);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    // A drag back to Verse 1 bar 3 puts the change's send time, 30, 6 beats after it.
    const dragged = rig!.clock.now();
    await drag(next, 24);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 1)]);
    await clockTo(dragged, 6 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 1)]);
    await clockTo(dragged, 6 * BEAT_MS);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's first slide on a drag back to before the send point of its second slide, which went early", async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    // Verse 1's change on 32 goes on 30, after the report at 16 and before the one at 31.
    await clockTo(rig!.clock.now(), 14 * BEAT_MS);
    await play(15, 31);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    await drag(next, 24);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 1)]);
  });

  it('sends nothing on a drag back that lands inside the lead before a slide that went early, nor when the playhead plays across its beat', async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    await clockTo(rig!.clock.now(), 14 * BEAT_MS);
    await play(15.5, 31.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    // 30.5 is past 30, the second slide's send point, and before its beat on 32.
    await drag(next, 30.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await play(2, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it('sends nothing on a drag back from past the beat of a slide that went early into the lead before it, nor when the playhead plays across its beat', async () => {
    const { next, play, triggers, clockTo } = await leadRig(8);
    await play(8, 16);
    await clockTo(rig!.clock.now(), 14 * BEAT_MS);
    // Past the second slide's beat on 32, where it stops counting as sent early.
    await play(20, 36);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    // 31 is past 30, the second slide's send point, and before its beat on 32: the screen shows it.
    await drag(next, 31);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await play(1.5, 32.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Chorus 1's second slide on a drag back to it after the wrap's slide went early, and the first slide again 2 beats before the next wrap", async () => {
    const { next, play, triggers, clockTo } = await loopChorus();
    await play(24, 104);
    await clockTo(rig!.clock.now(), 6 * BEAT_MS);
    await play(7, 111);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);

    // 100 is in the second slide's span, from 96 to the wrap on 112.
    const dragged = rig!.clock.now();
    await drag(next, 100);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);
    // The wrap on 112 brings the first slide back on 110, 10 beats after the drag.
    await clockTo(dragged, 10 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6)]);
    await clockTo(dragged, 10 * BEAT_MS);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 5)]);
  });

  it('measures each slide change inside a loop, the wrap included, against its beat less the lead, as outside one', async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const { lead, play, triggers } = await leadRig(8, { latenessLog: { path } });
    await play(8, 16);
    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 1);
    // Half a beat past the change on 32, the wrap to half a beat past Verse 1's start, and 32 again.
    await play(16.5, 32.5);
    await play(16, 16.5);
    await play(16, 32.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    await rig!.close();
    setRig(undefined);
    expect((await latenessLines(path)).map(({ slide, cause, lateMs }) => ({ slide, cause, lateMs }))).toEqual([
      { slide: 1, cause: 'played-into', lateMs: 1000 },
      { slide: 2, cause: 'played-into', lateMs: 1250 },
      { slide: 1, cause: 'loop', lateMs: 1250 },
      { slide: 2, cause: 'played-into', lateMs: 1250 },
    ]);
  });

  // The lead across a song boundary: when a song plays on into the next, its end toggle on Continue,
  // the next song's first slide goes the lead before its downbeat too.
  it("sends Holy Forever's Count Off slide 2 beats before its downbeat when the playhead plays on from Ancient Gates' End, a bar before it", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: NOVEMBER_8_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    // Across Ancient Gates' End on 40, which clears, to 41, a beat later on the server's clock too: the
    // crossing is scheduled on the End's report, and a report a whole beat off it keeps it.
    await play(4, 40);
    await clockTo(rig!.clock.now(), BEAT_MS);
    await play(1, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    // Holy Forever's Count Off starts on 44 and shows slide 1; 2 beats before it is 42, 1 beat after
    // the report at 41.
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(3.5, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    // The End outside the lead cleared on its own beat, before the crossing.
    expect((await sent()).slice(before - 1)).toEqual([CLEAR, trigger(HOLY_FOREVER, 0)]);
  });

  // November 8 with Ancient Gates' Interlude running on to its End on 44, on Holy Forever's Count Off:
  // an overlap, so the end toggle starts on Continue.
  const OVERLAP_CUE_POINTS: CuePoint[] = NOVEMBER_8_CUE_POINTS.map((point) => (point.name === '1 - End' ? { ...point, time: 44 } : point));

  it("sends Holy Forever's Count Off slide 2 beats before its downbeat, and neither Ancient Gates' End clear nor the slide again on the beat they share", async () => {
    const { play, sent, clockTo } = await leadRig(36, { cuePoints: OVERLAP_CUE_POINTS });
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(3.5, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  // November 8 with Ancient Gates' Interlude running on to its End on 43, a beat before Holy Forever's
  // Count Off: inside the lead of its slide 1, sent on 42. A gap, so the end toggle starts on Stop.
  const INSIDE_LEAD_CUE_POINTS: CuePoint[] = NOVEMBER_8_CUE_POINTS.map((point) => (point.name === '1 - End' ? { ...point, time: 43 } : point));

  it("sends Holy Forever's Count Off slide 2 beats before its downbeat, and no clear for Ancient Gates' End a beat before it, nor the slide again on the downbeat", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    // The End on its own report, then the Count Off on the next.
    await play(2.5, 43.5);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(1, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  // The rig above with Ancient Gates on Continue and ProPresenter's status stream open, once Holy
  // Forever's Count Off slide went early on 42, a beat before Ancient Gates' End on 43, and the
  // number of cues ProPresenter had received before it went.
  const crossedEarly = async () => {
    const started = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await pro!.streaming();
    await started.lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await started.play(5, 41);
    const reported = rig!.clock.now();
    const before = (await started.sent()).length;
    await started.clockTo(reported, 1 * BEAT_MS + 100);
    expect((await started.sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    return { ...started, before };
  };

  // Each forgets the slide sent early, so Ancient Gates' End, inside its lead, sends it again in place
  // of the End's clear (setlist-controller#352).
  it("sends Holy Forever's Count Off slide again for Ancient Gates' End, and no clear, when ProPresenter went offline and back after the slide went early", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, next, play, sent, before } = await crossedEarly();
    const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
    pro!.dropStreams();
    await offline;
    const online = next((snapshot) => proRow(snapshot)?.connection === 'online');
    clock.advance(POLL_MS);
    await online;
    await pro!.streaming();
    await play(2.5, 43.5);

    await vi.waitFor(async () => expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0), trigger(HOLY_FOREVER, 0)]), { interval: 5 });
  });

  it("sends Holy Forever's Count Off slide again for Ancient Gates' End, and no clear, when a slide pressed by hand paused ProPresenter after the slide went early and the producer armed it again", async () => {
    const { clock, producer, next, play, sent, before } = await crossedEarly();
    // Holy Forever's second slide, pressed by hand, past the adapter's window.
    clock.advance(PAST_WINDOW_MS);
    const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
    await pro!.sendSlide(HOLY_FOREVER, 1);
    await paused;
    const armed = next((snapshot) => proRow(snapshot)?.arm === 'armed');
    producer.send({ kind: 'arm', target: 'propresenter' });
    await armed;
    await play(2.5, 43.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0), trigger(HOLY_FOREVER, 0)]);
  });

  it("sends Holy Forever's Count Off slide again for Ancient Gates' End, and no clear, when the producer disarmed ProPresenter after the slide went early and armed it again", async () => {
    const { producer, next, play, sent, before } = await crossedEarly();
    const disarmed = next((snapshot) => proRow(snapshot)?.arm === 'disarmed');
    producer.send({ kind: 'disarm', target: 'propresenter' });
    await disarmed;
    const armed = next((snapshot) => proRow(snapshot)?.arm === 'armed');
    producer.send({ kind: 'arm', target: 'propresenter' });
    await armed;
    await play(2.5, 43.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0), trigger(HOLY_FOREVER, 0)]);
  });

  // Holy Forever, whose presentation closes on its Ending group, index 24, playing on from its End on
  // 16 into Worthy Of It All's Verse 1 on the same beat: an overlap, so the end toggle starts on
  // Continue.
  const INTO_WORTHY_CUE_POINTS: CuePoint[] = [
    { name: '1 - Count Off (Holy Forever)', time: 4 },
    { name: '1 - Intro', time: 8 },
    { name: '1 - End', time: 16 },
    { name: '2 - Verse 1 (Worthy Of It All)', time: 16 },
    { name: '2 - Chorus', time: 32 },
    { name: '2 - End', time: 48 },
  ];

  it("sends Worthy Of It All's first slide 2 beats before its downbeat, and never Holy Forever's Ending group for its End on that downbeat", async () => {
    const { play, sent, clockTo } = await leadRig(10, { cuePoints: INTO_WORTHY_CUE_POINTS });
    await play(3, 13);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    // Worthy Of It All's Verse 1 starts on 16; 2 beats before it is 14, 1 beat after the report at 13.
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    await play(3.5, 16.5);

    expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    expect(await sent()).not.toContain(trigger(HOLY_FOREVER, 24));
  });

  it("sends Holy Forever's Ending group 2 beats before its End, and nothing for Worthy Of It All early, when Holy Forever is set to stop at its End", async () => {
    const { lead, play, sent, clockTo } = await leadRig(10, { cuePoints: INTO_WORTHY_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'stop' }, (snapshot) => snapshot.endToggles[1] === 'stop');
    await play(3, 13);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    await clockTo(reported, 1 * BEAT_MS + 100);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 24)]);
  });

  // An End played into inside the crossing's lead, with the crossing not sent early, shows the
  // crossing's slide at once in place of its own, as a landing there does (setlist-controller#352).
  it("sends only Holy Forever's Count Off slide, and no clear for Ancient Gates' End, on the beat they share when a Fade out dropped the slide before it went early", async () => {
    const { leader, producer, row, play, sent } = await leadRig(36, { cuePoints: OVERLAP_CUE_POINTS });
    await play(4, 40);
    const before = (await sent()).length;
    // In the Interlude's last bar, the crossing waits for 42. The leader fades out, which drops it, and
    // the producer arms ProPresenter again before then.
    leader.send({ kind: 'fade-out' });
    await row((row) => row.arm === 'paused' && row.pause === 'fade-out');
    producer.send({ kind: 'arm', target: 'propresenter' });
    await row((row) => row.arm === 'armed');
    // One report carries the playhead from 40 across 42 to the shared beat.
    await play(4.5, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  // The crossing's lead dropped by a Fade out, as above, with Ancient Gates' End on 43 a beat before
  // Holy Forever's Count Off, its End and the Count Off each on its own report.
  const fadedInsideLead = async (latenessLog?: { path: string }) => {
    const started = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS, latenessLog });
    await started.lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await started.play(5, 41);
    const before = (await started.sent()).length;
    // The crossing waits for 42. The leader fades out, which drops it, and the producer arms
    // ProPresenter again before then.
    started.leader.send({ kind: 'fade-out' });
    await started.row((row) => row.arm === 'paused' && row.pause === 'fade-out');
    started.producer.send({ kind: 'arm', target: 'propresenter' });
    await started.row((row) => row.arm === 'armed');
    return { ...started, before };
  };

  it("sends only Holy Forever's Count Off slide for Ancient Gates' End a beat before it, and nothing on its downbeat, when a Fade out dropped the slide before it went early", async () => {
    const { play, sent, before } = await fadedInsideLead();
    // One report carries the playhead from 41 across 42 and the End on 43.
    await play(2.5, 43.5);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(1, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  // The jump takes the playhead away before Holy Forever, so its first slide must not go up meanwhile
  // (setlist-controller#313).
  it("sends Ancient Gates' End clear, never Holy Forever's Count Off slide, when a jump tapped before the End still waits, and the jump's own slide on its landing", async () => {
    const { leader, lead, next, play, sent } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await play(5, 41);
    const before = (await sent()).length;

    // The jump to Verse 1 waits for the bar line on 44, past the End on 43.
    const waiting = next((snapshot) => snapshot.jump?.section === 2);
    leader.send({ kind: 'jump', song: 1, section: 2 });
    await waiting;
    await play(2.5, 43.5);
    expect((await sent()).slice(before)).toEqual([CLEAR]);
    const landed = next((snapshot) => snapshot.jump === null && snapshot.position !== null && snapshot.position < 24);
    rig!.live.advance(BEAT_MS);
    await landed;

    expect((await sent()).slice(before)).toEqual([CLEAR, trigger(ANCIENT_GATES, 1)]);
  });

  it("measures Holy Forever's Count Off slide, sent for Ancient Gates' End, against its beat less the lead, and logs no line for the End", async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const { play, sent, before } = await fadedInsideLead({ path });
    await play(2.5, 43.5);
    await play(1, 44.5);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);

    await rig!.close();
    setRig(undefined);
    // The report at 43.5 is 1.5 beats past the slide's send point, 42.
    expect((await latenessLines(path)).map(({ song, section, slide, cause, lateMs }) => ({ song, section, slide, cause, lateMs }))).toEqual([
      { song: 2, section: 'Count Off', slide: 0, cause: 'played-into', lateMs: 750 },
    ]);
  });

  it("sends only Holy Forever's Count Off slide for Ancient Gates' End a beat before it, when ProPresenter was paused at the slide's send time and the producer armed it again", async () => {
    const { clock, producer, lead, next, play, sent, clockTo } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await pro!.streaming();
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    const before = (await sent()).length;
    // Holy Forever's second slide, pressed by hand, past the adapter's window, before the crossing's
    // send point on 42.
    clock.advance(PAST_WINDOW_MS);
    const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
    await pro!.sendSlide(HOLY_FOREVER, 1);
    await paused;
    await play(5, 41);
    // The server's clock passes 42 while ProPresenter is paused, which drops the crossing.
    await clockTo(rig!.clock.now(), 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([]);
    const armed = next((snapshot) => proRow(snapshot)?.arm === 'armed');
    producer.send({ kind: 'arm', target: 'propresenter' });
    await armed;
    await play(2.5, 43.5);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(1, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  it("sends only Worthy Of It All's first slide, and never Holy Forever's Ending group, for Holy Forever's End on the beat they share when a Fade out dropped the slide before it went early", async () => {
    const { leader, producer, row, play, sent } = await leadRig(10, { cuePoints: INTO_WORTHY_CUE_POINTS });
    const before = (await sent()).length;
    // Worthy Of It All's first slide waits for 14. The leader fades out, which drops it, and the
    // producer arms ProPresenter again before then.
    leader.send({ kind: 'fade-out' });
    await row((row) => row.arm === 'paused' && row.pause === 'fade-out');
    producer.send({ kind: 'arm', target: 'propresenter' });
    await row((row) => row.arm === 'armed');
    // One report carries the playhead from 10 across 14 to the shared beat.
    await play(6.5, 16.5);

    expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    expect(await sent()).not.toContain(trigger(HOLY_FOREVER, 24));
  });

  // The cue requests ProPresenter has received since `from`, the clear and Holy Forever's Count Off
  // slide, polled for up to 400 ms, under the rig's 1000 ms request timeout, or until both came.
  const cuesReceived = async (from: number) => {
    const isCue = (path: string) => path === CLEAR || path === trigger(HOLY_FOREVER, 0);
    let received: string[] = [];
    for (let tries = 0; tries < 16 && received.length < 2; tries += 1) {
      received = pro!.requests.slice(from).map(({ path }) => path).filter(isCue);
      if (received.length < 2) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return received;
  };

  it("sends only Holy Forever's Count Off slide for Ancient Gates' End and its Count Off in one move while ProPresenter holds every request, and nothing after it answers", async () => {
    const { leader, producer, row, play, sent } = await leadRig(36, { cuePoints: OVERLAP_CUE_POINTS });
    await play(4, 40);
    leader.send({ kind: 'fade-out' });
    await row((row) => row.arm === 'paused' && row.pause === 'fade-out');
    producer.send({ kind: 'arm', target: 'propresenter' });
    await row((row) => row.arm === 'armed');
    const before = (await sent()).length;
    const from = pro!.requests.length;
    // ProPresenter holds every request. One report crosses Ancient Gates' End and Holy Forever's Count
    // Off, which hands only the slide, for the End, in one move.
    pro!.hang();
    await play(4.5, 44.5);

    const received = await cuesReceived(from);
    pro!.answer();
    expect(received).toEqual([trigger(HOLY_FOREVER, 0)]);
    // Nothing goes after ProPresenter answers the slide.
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  // November 8 with Ancient Gates' End on 41.9, just before the lead of Holy Forever's Count Off slide,
  // sent on 42.
  const END_ON_41_9_CUE_POINTS: CuePoint[] = NOVEMBER_8_CUE_POINTS.map((point) => (point.name === '1 - End' ? { ...point, time: 41.9 } : point));

  // The End on 41.9 played into, reported only after Holy Forever's Count Off slide went early on 42:
  // the screen shows the slide for a place past the End, so the End's clear would blank it
  // (setlist-controller#370).
  const endAfterEarly = async (latenessLog?: { path: string }) => {
    const started = await leadRig(36, { cuePoints: END_ON_41_9_CUE_POINTS, latenessLog });
    await started.lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await started.play(5.85, 41.85);
    const reported = rig!.clock.now();
    // Holy Forever's Count Off slide goes early on 42, 0.15 beat after the report.
    await started.clockTo(reported, 0.15 * BEAT_MS + 1);
    const early = await started.sent();
    expect(early.at(-1)).toBe(trigger(HOLY_FOREVER, 0));
    return { ...started, early };
  };

  it("sends nothing for Ancient Gates' End, and not Holy Forever's Count Off slide again, when the End comes just after the slide went early", async () => {
    const { play, sent, early } = await endAfterEarly();
    const from = pro!.requests.length;
    // ProPresenter holds every request. The next report crosses the End on 41.9, after the slide
    // for 44 went, so the End sends nothing.
    pro!.hang();
    await play(0.2, 42.05);

    const received = await cuesReceived(from);
    pro!.answer();
    expect(received).toEqual([]);
    expect((await sent()).slice(early.length)).toEqual([]);
    // The Count Off's downbeat on 44 finds the slide sent early, and sends nothing either.
    await play(2.5, 44.55);

    expect((await sent()).slice(early.length)).toEqual([]);
  });

  it("sends Ancient Gates' End clear and then Holy Forever's Count Off slide, when Live reports the End before the slide went early", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: END_ON_41_9_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    const before = (await sent()).length;
    // The report on 41.95 crosses the End on 41.9 before the slide's send point on 42.
    await play(5.95, 41.95);
    const reported = rig!.clock.now();
    expect((await sent()).slice(before)).toEqual([CLEAR]);
    await clockTo(reported, 0.05 * BEAT_MS + 1);
    await vi.waitFor(async () => expect((await sent()).slice(before)).toEqual([CLEAR, trigger(HOLY_FOREVER, 0)]), { interval: 5 });
    await play(2.5, 44.45);

    expect((await sent()).slice(before)).toEqual([CLEAR, trigger(HOLY_FOREVER, 0)]);
  });

  it("sends Ancient Gates' End clear, and not Holy Forever's Count Off slide again, when the leader sets it to stop at its End after the slide went early on 42", async () => {
    const { lead, play, sent, early } = await endAfterEarly();
    // The song no longer plays on, so the slide sent early is forgotten, and the End goes as it would.
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'stop' }, (snapshot) => snapshot.endToggles[1] === 'stop');
    await play(0.2, 42.05);

    expect((await sent()).slice(early.length)).toEqual([CLEAR]);
  });

  it("sends Ancient Gates' Turnaround clear when the playhead is dragged back into it after Holy Forever's Count Off slide went early on 42", async () => {
    const { next, sent, early } = await endAfterEarly();
    // The Turnaround, from 24 to 32, clears. The drag lands behind where the slide went, so the screen
    // no longer belongs to Holy Forever.
    const moved = next((snapshot) => near(snapshot.position, 26));
    rig!.live.setPosition(26);
    await moved;

    expect((await sent()).slice(early.length)).toEqual([CLEAR]);
  });

  it("logs no line for Ancient Gates' End, and one for Holy Forever's Count Off slide, when the End comes just after the slide went early", async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const { play, sent, early } = await endAfterEarly({ path });
    await play(0.2, 42.05);
    await play(2.5, 44.55);
    expect((await sent()).slice(early.length)).toEqual([]);

    await rig!.close();
    setRig(undefined);
    expect((await latenessLines(path)).map(({ song, section, slide, cause }) => ({ song, section, slide, cause }))).toEqual([
      { song: 2, section: 'Count Off', slide: 0, cause: 'played-into' },
    ]);
  });

  // The cue requests ProPresenter has received since `from`, every trigger and clear, polled for 400
  // ms, under the rig's 1000 ms request timeout, or until a second came.
  const heldCues = async (from: number) => {
    let received: string[] = [];
    for (let tries = 0; tries < 16 && received.length < 2; tries += 1) {
      received = pro!.requests.slice(from).map(({ path }) => path).filter((path) => CUE_PATH.test(path) || path === CLEAR);
      if (received.length < 2) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return received;
  };

  it("sends only Verse 3's last slide after Chorus 1's held slide, when Verse 3's three slides are handed while it is out", async () => {
    const { play, sent } = await leadRig(88);
    const before = (await sent()).length;
    const from = pro!.requests.length;
    // ProPresenter holds every request. Chorus 1's second slide, on 96, goes out on the report there,
    // and Verse 3's three slides, on 112, 124 and 132, sent on 110, 122 and 130, are each handed on
    // the report past their send while it is out.
    pro!.hang();
    await play(8, 96);
    await play(16, 112);
    await play(10.5, 122.5);
    await play(8, 130.5);

    const received = await heldCues(from);
    pro!.answer();
    expect(received).toEqual([trigger(ANCIENT_GATES, 6)]);
    await vi.waitFor(async () => expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 9)]), { interval: 5 });
  });

  // A press goes out after the cue handed before it, and moves from that cue's slide
  // (setlist-controller#309), so neither the press nor a cue before it is dropped.
  it("sends a Next slide press and Verse 3's first slide before it after Chorus 1's held slide, dropping only the slide handed after the press that a later one replaces", async () => {
    const { producer, play, sent } = await leadRig(88);
    const before = (await sent()).length;
    const from = pro!.requests.length;
    const cuesAndNext = () =>
      pro!.requests
        .slice(from)
        .map(({ path }) => path)
        .filter((path) => CUE_PATH.test(path) || path === CLEAR || path === NEXT);
    // ProPresenter holds every request. Chorus 1's second slide, on 96, goes out on the report there,
    // and Verse 3's first slide, a Next slide press, and Verse 3's second and third slides, sent on 122
    // and 130, are each handed while it is out.
    pro!.hang();
    await play(8, 96);
    await play(16, 112);
    producer.send({ kind: 'run-button', target: 'propresenter', button: 'next' });
    // The press waits behind the held slide with nothing to see, so give the server time to take it.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await play(10.5, 122.5);
    await play(8, 130.5);

    const received = await heldCues(from);
    pro!.answer();
    expect(received).toEqual([trigger(ANCIENT_GATES, 6)]);
    await vi.waitFor(() => expect(cuesAndNext()).toEqual([trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7), NEXT, trigger(ANCIENT_GATES, 9)]), { interval: 5 });
    expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 6), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 9)]);
  });

  it("sends the Turnaround's clear and then Verse 2's second slide after Verse 1's held slide, dropping Verse 2's first slide handed between them", async () => {
    const { play, sent } = await leadRig(12, { cuePoints: SHORT_TURNAROUND });
    await play(4, 16);
    const before = (await sent()).length;
    const from = pro!.requests.length;
    // ProPresenter holds every request. Verse 1's change on 20 goes out on the report past 18, then the
    // Turnaround's clear on 24, Verse 2's first slide on 25 and its second, on 41, sent on 39, are each
    // handed while it is out.
    pro!.hang();
    await play(2.5, 18.5);
    await play(6, 24.5);
    await play(1, 25.5);
    await play(14, 39.5);

    const received = await heldCues(from);
    pro!.answer();
    expect(received).toEqual([trigger(ANCIENT_GATES, 2)]);
    await vi.waitFor(async () => expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 2), CLEAR, trigger(ANCIENT_GATES, 4)]), { interval: 5 });
  });

  it("sends the Turnaround's clear straight after Verse 1's held first slide, dropping its second slide handed between them", async () => {
    const { play, sent } = await leadRig(12, { cuePoints: NOVEMBER_8_CUE_POINTS });
    const before = (await sent()).length;
    const from = pro!.requests.length;
    // ProPresenter holds every request. Verse 1's first slide goes out on the report at 16, then its
    // change on 20, sent on 18, and the Turnaround's clear on 24 are each handed while it is out.
    pro!.hang();
    await play(4, 16);
    await play(2.5, 18.5);
    await play(6, 24.5);

    const received = await heldCues(from);
    pro!.answer();
    expect(received).toEqual([trigger(ANCIENT_GATES, 1)]);
    await vi.waitFor(async () => expect((await sent()).slice(before)).toEqual([trigger(ANCIENT_GATES, 1), CLEAR]), { interval: 5 });
  });

  it("sends nothing for Holy Forever early when Ancient Gates is set to stop at its End inside the lead, and the End clears", async () => {
    const { play, sent, clockTo } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([]);
    await play(2.5, 43.5);

    expect((await sent()).slice(before)).toEqual([CLEAR]);
  });

  it("sends nothing for Holy Forever early when the leader sets Ancient Gates to stop at its End after the slide was scheduled, and the End clears", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'stop' }, (snapshot) => snapshot.endToggles[1] === 'stop');

    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([]);
    await play(2.5, 43.5);

    expect((await sent()).slice(before)).toEqual([CLEAR]);
  });

  it("sends Ancient Gates' End clear when the leader sets it to stop at its End after Holy Forever's slide went early", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);

    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'stop' }, (snapshot) => snapshot.endToggles[1] === 'stop');
    await play(2.5, 43.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0), CLEAR]);
  });

  it("sends Holy Forever's Count Off slide 2 beats before its downbeat when the leader sets Ancient Gates to continue after the last report", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');

    await clockTo(reported, 1 * BEAT_MS + 100);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  // Next on Ancient Gates' last section, its Interlude, jumps to its End: the End cue the jump raises
  // follows the same rule as one the playhead plays into (setlist-controller#306).
  it("sends no clear for Ancient Gates' End when Next jumps there a beat before Holy Forever's Count Off, after its slide went early, nor the slide again on the downbeat", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);

    await lead({ kind: 'next' }, (snapshot) => snapshot.jump?.section === 'end');
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    // Playback reaches the End on 43 while the jump waits, which raises it as the jump's landing. Live
    // still makes the jump on the bar line, 44, back to the End, and plays on into the Count Off.
    await play(2.5, 43.5);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(1.25, 43.75);
    await play(1, 44.75);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  // A landing inside a change's lead shows that change's slide at once (setlist-controller#315).
  it("sends only Holy Forever's Count Off slide, and no clear, when Next jumps to Ancient Gates' End a beat before it, before the slide went early", async () => {
    const { lead, play, sent } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await play(5, 41);
    const before = (await sent()).length;

    // Next drops Holy Forever's Count Off slide waiting for 42, and the server's clock never reaches
    // 42, so it never went early. Playback reaches the End on 43, inside its lead, while the jump
    // waits, which raises the End as the jump's landing.
    await lead({ kind: 'next' }, (snapshot) => snapshot.jump?.section === 'end');
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(2.5, 43.5);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    // Live still makes the jump on the bar line, 44, back to the End, and plays on into the Count Off.
    await play(1.25, 43.75);
    await play(1, 44.75);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  it("sends no clear for Ancient Gates' End when Next jumps there on the beat it shares with Holy Forever's Count Off, after its slide went early, nor the slide again", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: OVERLAP_CUE_POINTS });
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);

    await lead({ kind: 'next' }, (snapshot) => snapshot.jump?.section === 'end');
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(3.5, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  it("sends Holy Forever's Intro slide at once from Ancient Gates' End when Next jumps there with a lead longer than the Count Off, since the jump dropped it", async () => {
    const { lead, play, sent } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS, leadBeats: 6 });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    const before = (await sent()).length;
    // Holy Forever's Count Off slide, on 44, goes 6 beats early, on 38: at once on the report at 39. It
    // schedules its Intro's slide, on 48, for 42.
    await play(3, 39);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(2, 41);

    // Next drops the Intro's slide waiting for 42. The End on 43 sends no clear, and schedules it again,
    // past its send time, so it goes at once.
    await lead({ kind: 'next' }, (snapshot) => snapshot.jump?.section === 'end');
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(2.5, 43.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0), trigger(HOLY_FOREVER, 0)]);
  });

  it("sends Ancient Gates' End clear when Next jumps there and it is set to stop at its End inside the lead", async () => {
    const { lead, play, sent } = await leadRig(36, { cuePoints: INSIDE_LEAD_CUE_POINTS });
    await play(5, 41);
    const before = (await sent()).length;

    await lead({ kind: 'next' }, (snapshot) => snapshot.jump?.section === 'end');
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(2.5, 43.5);

    expect((await sent()).slice(before)).toEqual([CLEAR]);
  });

  // The End on the beat it shares with the crossing is inside the crossing's lead, so the jump's
  // landing there shows the crossing's slide at once (setlist-controller#315).
  it("sends no clear for Ancient Gates' End, and Holy Forever's Count Off slide once, when Next jumps there after a Fade out dropped the slide before it went early", async () => {
    const { leader, producer, row, lead, play, sent } = await leadRig(36, { cuePoints: OVERLAP_CUE_POINTS });
    await play(4, 40);
    const before = (await sent()).length;
    leader.send({ kind: 'fade-out' });
    await row((row) => row.arm === 'paused' && row.pause === 'fade-out');
    producer.send({ kind: 'arm', target: 'propresenter' });
    await row((row) => row.arm === 'armed');

    await lead({ kind: 'next' }, (snapshot) => snapshot.jump?.section === 'end');
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    // One report carries the playhead from 40 across 42 to the shared beat.
    await play(4.5, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  it("sends no clear for Ancient Gates' End on the beat it shares with Holy Forever's Count Off, after the slide went early, with a lead of a bar", async () => {
    const { play, sent, clockTo } = await leadRig(36, { cuePoints: OVERLAP_CUE_POINTS, leadBeats: 4 });
    await play(3, 39);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await clockTo(reported, 5 * BEAT_MS + 100);
    await play(5.1, 44.1);
    await play(1, 45.1);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0), trigger(HOLY_FOREVER, 0)]);
  });

  // November 8 with Ancient Gates' End taken out: its Interlude, from 32, which clears, runs on to Holy
  // Forever's Count Off on 44. A song with no End never stops Live, so it always plays on into the
  // next song, though its end toggle starts on Stop and the pages show No End in its place.
  const NO_END_CUE_POINTS: CuePoint[] = NOVEMBER_8_CUE_POINTS.filter(({ name }) => name !== '1 - End');

  it("sends Holy Forever's Count Off slide 2 beats before its downbeat when Ancient Gates has no End, its end toggle left on Stop, and not again on the downbeat", async () => {
    const { play, sent, clockTo } = await leadRig(36, { cuePoints: NO_END_CUE_POINTS });
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;

    // Holy Forever's Count Off starts on 44 and shows slide 1; 2 beats before it is 42, 1 beat after
    // the report at 41.
    await clockTo(reported, 1 * BEAT_MS - 100);
    expect((await sent()).slice(before)).toEqual([]);
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
    await play(3.5, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  it("sends Holy Forever's Count Off slide once when the leader sets Ancient Gates, with no End, to continue and then to stop after the slide went early", async () => {
    const { lead, play, sent, clockTo } = await leadRig(36, { cuePoints: NO_END_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
    await play(5, 41);
    const reported = rig!.clock.now();
    const before = (await sent()).length;
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);

    // The toggle does nothing to a song with no End, which plays on into Holy Forever all the same.
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'stop' }, (snapshot) => snapshot.endToggles[1] === 'stop');
    await play(3.5, 44.5);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 0)]);
  });

  it("sends nothing early past Holy Forever's Verse 1 when Holy Forever, the last song, has no End", async () => {
    const { play, sent, clockTo } = await leadRig(50, { cuePoints: NOVEMBER_8_CUE_POINTS.filter(({ name }) => name !== '2 - End') });
    await play(3, 53);
    const reported = rig!.clock.now();
    const before = (await sent()).length;
    // Verse 1, Holy Forever's last section, starts on 56 and shows its first slide; 2 beats before it
    // is 54, 1 beat after the report at 53.
    await clockTo(reported, 1 * BEAT_MS + 100);
    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 1)]);

    // On through Verse 1 and four bars past where its End was, on the server's clock too.
    await play(4, 57);
    await clockTo(rig!.clock.now(), 4 * BEAT_MS);
    await play(16, 73);
    await clockTo(rig!.clock.now(), 8 * BEAT_MS);

    expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 1)]);
  });
});
