import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import { startFakeProPresenter } from './fake-propresenter.ts';
import { ANCIENT_GATES, ANCIENT_GATES_CUE_POINTS, armedRig, BEAT_MS, CLEAR, closeAfterEach, fileCheck, HOLY_FOREVER, HOUSE_OF_THE_LORD, JUMP, latenessLines, LOOP, matched, near, newFolder, noEndThenHolyForever, NOVEMBER_8, NOVEMBER_8_CUE_POINTS, OCTOBER_11, OCTOBER_25, PAST_WINDOW_MS, pro, proRow, rig, SET, setPro, setRig, SHORT_VERSE_3, SLIDES_CUE_POINTS, THERE_IS_FREEDOM, trigger, UNNAMED_11, UNNAMED_12, WORTHY_OF_IT_ALL, WORTHY_OF_IT_ALL_CUE_POINTS } from './propresenter-harness.ts';

// The ProPresenter target (test/propresenter-harness.ts): the cue, its lateness and the slides inside a section.

closeAfterEach();

describe('the cue', () => {
  it('triggers nothing with no playlist picked', async () => {
    const { play, triggers } = await armedRig({ position: 8 });

    await play(8, 16);
    await play(16, 32);

    expect(await triggers()).toEqual([]);
  });

  it("triggers each section's group in the song's presentation by the group's exact name, and again on a jump landing and a loop wrap", async () => {
    const { play, lead, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id });

    await play(8, 16);
    await play(16, 32);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5), trigger(THERE_IS_FREEDOM, 6)]);

    // The bar line after 32 is 36, so Live lands on the pre chorus, 16, and plays on a beat.
    await lead({ kind: 'jump', song: 1, section: 1 }, (snapshot) => snapshot.jump?.section === 1);
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(5, 17);
    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 1);
    await play(15, 16);

    expect((await triggers()).slice(2)).toEqual([trigger(THERE_IS_FREEDOM, 5), trigger(THERE_IS_FREEDOM, 5)]);
  });

  it("triggers a song's End as its presentation's Ending group, which the songs' presentations close on, when the song's last section does not clear", async () => {
    // The End follows the Chorus, which has a group, so nothing cleared before it. Its 4 slides change
    // at 40, 48 and 56, so a start at 57 meets no change on the way to the End.
    const chorusLast: CuePoint[] = [
      { name: '1 - Verse 1 (There Is Freedom)', time: 0 },
      { name: '1 - pre chorus', time: 16 },
      { name: '1 - Chorus', time: 32 },
      { name: '1 - End', time: 64 },
    ];
    const { play, sent } = await armedRig({ position: 57, playlist: OCTOBER_25.id, cuePoints: chorusLast });

    await play(7, 64);

    expect(await sent()).toEqual([trigger(THERE_IS_FREEDOM, 36)]);
  });

  it('clears at the End of a song with an Ending group and no Ending section, after its Outro cleared, and never brings the Ending group back', async () => {
    const { play, sent } = await armedRig({ position: 40, playlist: OCTOBER_25.id });

    await play(8, 48);
    expect(await sent()).toEqual([CLEAR]);
    await play(16, 64);

    expect(await sent()).toEqual([CLEAR, CLEAR]);
    expect(await sent()).not.toContain(trigger(THERE_IS_FREEDOM, 36));
  });

  it("triggers a song's End as a group named End over one named Ending, when the presentation has both", async () => {
    setPro(await startFakeProPresenter());
    pro!.renameGroup(THERE_IS_FREEDOM, 'Turnaround', 'End');
    const { play, triggers } = await armedRig({ position: 56, playlist: OCTOBER_25.id });

    await play(8, 64);

    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 10)]);
  });

  it("triggers Ending once for a song with an Ending section of its own, at that section, and clears at its End when the presentation has no End group", async () => {
    // A built set keeps a song's Ending locator as a section and adds its End after it.
    const ending: CuePoint[] = [
      { name: '1 - Verse 1 (There Is Freedom)', time: 0 },
      { name: '1 - Chorus', time: 32 },
      { name: '1 - Ending', time: 48 },
      { name: '1 - End', time: 64 },
    ];
    const { play, sent } = await armedRig({ position: 40, playlist: OCTOBER_25.id, cuePoints: ending });

    await play(8, 48);
    expect(await sent()).toEqual([trigger(THERE_IS_FREEDOM, 36)]);
    await play(16, 64);

    expect(await sent()).toEqual([trigger(THERE_IS_FREEDOM, 36), CLEAR]);
  });

  it("triggers Ending at a song's own Ending section and still its End group at its End, when the presentation has one", async () => {
    setPro(await startFakeProPresenter());
    pro!.renameGroup(THERE_IS_FREEDOM, 'Turnaround', 'End');
    const ending: CuePoint[] = [
      { name: '1 - Verse 1 (There Is Freedom)', time: 0 },
      { name: '1 - Chorus', time: 32 },
      { name: '1 - Ending', time: 48 },
      { name: '1 - End', time: 64 },
    ];
    const { play, triggers } = await armedRig({ position: 40, playlist: OCTOBER_25.id, cuePoints: ending });

    await play(8, 48);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 36)]);
    await play(16, 64);

    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 36), trigger(THERE_IS_FREEDOM, 10)]);
  });

  it('clears for a section with no group of its name after the first with one, and for an End with neither an End nor an Ending group, and sends nothing for a song in no presentation or a placeholder', async () => {
    // There Is Freedom's Ending group renamed, so its End has no group to trigger either.
    setPro(await startFakeProPresenter());
    pro!.renameGroup(THERE_IS_FREEDOM, 'Ending', 'Coda');
    const { play, sent } = await armedRig({ position: 40, playlist: OCTOBER_25.id });

    // Outro, There Is Freedom's End, House of the Lord (not in October 25), Prayer and No Such Song.
    await play(8, 48);
    await play(16, 64);
    await play(16, 80);
    await play(16, 96);
    await play(8, 104);

    expect(await sent()).toEqual([CLEAR, CLEAR]);
  });

  it("shows slide 1 for each section before a song's first section with a group, as Ancient Gates' Count Off and Intro and Holy Forever's Count Off, triggers Holy Forever's Intro as its Intro group, and clears after the first", async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { play, lead, sent } = await armedRig({ position: 0, playlist: NOVEMBER_8.id, cuePoints: NOVEMBER_8_CUE_POINTS });
    await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');

    // Ancient Gates: Count Off, Intro, Verse 1, Turnaround, Interlude and End.
    await play(4, 4);
    await play(4, 8);
    await play(8, 16);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 0), trigger(ANCIENT_GATES, 0), trigger(ANCIENT_GATES, 1)]);
    await play(8, 24);
    await play(8, 32);
    await play(8, 40);
    expect((await sent()).slice(3)).toEqual([CLEAR, CLEAR, CLEAR]);

    // Holy Forever: Count Off, Intro and Verse 1.
    await play(4, 44);
    await play(4, 48);
    await play(8, 56);
    expect((await sent()).slice(6)).toEqual([trigger(HOLY_FOREVER, 0), trigger(HOLY_FOREVER, 0), trigger(HOLY_FOREVER, 1)]);
  });

  it('sends slide 1 or the clear again on Fire again in a section with no group, by the same rule', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { producer, play, sent } = await armedRig({ position: 6, playlist: NOVEMBER_8.id, cuePoints: NOVEMBER_8_CUE_POINTS });

    // In Ancient Gates' Count Off, before its first section with a group.
    producer.send({ kind: 'fire-again', target: 'propresenter' });
    await vi.waitFor(() => expect(pro!.triggers()).toHaveLength(1), { interval: 5 });
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 0)]);

    // In its Turnaround, after its Verse 1.
    await play(2, 8);
    await play(8, 16);
    await play(8, 24);
    expect((await sent()).slice(1)).toEqual([trigger(ANCIENT_GATES, 0), trigger(ANCIENT_GATES, 1), CLEAR]);
    producer.send({ kind: 'fire-again', target: 'propresenter' });
    await vi.waitFor(() => expect(pro!.slideCommands()).toHaveLength(2), { interval: 5 });

    expect((await sent()).slice(4)).toEqual([CLEAR]);
  });

  it("matches a song on the presentation's own name, so the item House of the Lord - [ Full ] matches the song House of the Lord, and triggers nothing on its arrangement Full", async () => {
    setPro(await startFakeProPresenter());
    pro!.authorize(HOUSE_OF_THE_LORD);
    const { play, latest, triggers } = await armedRig({ position: 56, playlist: OCTOBER_11.id });

    // Into House of the Lord's Chorus, which its presentation has, at 64.
    await play(8, 64);

    expect(await triggers()).toEqual([]);
    expect((await latest()).check).toEqual(
      fileCheck({
        names: ['There Is Freedom: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
        problems: ['House of the Lord: arrangement Full in ProPresenter, not Master'],
      }),
    );
  });

  // A Planning Center import can name a presentation for its recording, and ProPresenter gives no way to change that
  // own name; the producer renames its playlist item instead (setlist-controller#579).
  it("triggers the presentation whose own name differs when its playlist item's name is the song's title", async () => {
    setPro(await startFakeProPresenter());
    pro!.renamePresentation(THERE_IS_FREEDOM, 'There Is Freedom (Live)');
    const { play, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id });

    await play(8, 16);
    await play(16, 32);

    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5), trigger(THERE_IS_FREEDOM, 6)]);
  });

  it("triggers the presentation of the song's own name over an earlier item that carries the song's title", async () => {
    setPro(await startFakeProPresenter());
    pro!.renameItem(OCTOBER_25.id, LOOP, 'There Is Freedom');
    const { play, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id });

    await play(8, 16);
    await play(16, 32);

    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5), trigger(THERE_IS_FREEDOM, 6)]);
  });

  it('triggers nothing on a presentation this Mac is not authorized for', async () => {
    const { play, triggers } = await armedRig({ position: 56, playlist: OCTOBER_11.id });

    await play(8, 64);

    expect(await triggers()).toEqual([]);
  });

  it('triggers nothing for a playlist item with no presentation', async () => {
    setPro(await startFakeProPresenter());
    pro!.beforeSongsResolved();
    pro!.authorize(HOUSE_OF_THE_LORD);
    const { play, triggers } = await armedRig({ position: 56, playlist: OCTOBER_11.id });

    await play(8, 64);

    expect(pro!.requests.some(({ path }) => path === `/v1/presentation/${HOUSE_OF_THE_LORD}`)).toBe(false);
    expect(await triggers()).toEqual([]);
  });

  it('triggers the first slide of each section\'s group on the November 8 playlist, as at home, and clears at an End with no End or Ending group', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { play, sent } = await armedRig({ position: 8, playlist: NOVEMBER_8.id, cuePoints: ANCIENT_GATES_CUE_POINTS });

    await play(8, 16);
    await play(16, 32);
    await play(16, 48);
    await play(16, 64);

    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 3), trigger(ANCIENT_GATES, 5), CLEAR]);
  });

  it('triggers the second and third Chorus of Worthy Of It All as its second and third Chorus groups, and its second Verse 1 as its second Verse 1 group', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { play, triggers } = await armedRig({ position: 8, playlist: NOVEMBER_8.id, cuePoints: WORTHY_OF_IT_ALL_CUE_POINTS });

    await play(8, 16);
    await play(16, 32);
    await play(16, 48);
    await play(16, 64);

    expect(await triggers()).toEqual([trigger(WORTHY_OF_IT_ALL, 4), trigger(WORTHY_OF_IT_ALL, 8), trigger(WORTHY_OF_IT_ALL, 11), trigger(WORTHY_OF_IT_ALL, 14)]);
  });

  it('triggers a Chorus past the last Chorus group of Worthy Of It All as that last group, and clears at its End, which has no End or Ending group', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { play, sent } = await armedRig({ position: 72, playlist: NOVEMBER_8.id, cuePoints: WORTHY_OF_IT_ALL_CUE_POINTS });

    // The Bridge, the fourth, fifth and sixth Chorus, and the End.
    await play(8, 80);
    await play(16, 96);
    await play(16, 112);
    await play(16, 128);
    await play(16, 144);

    expect(await sent()).toEqual([trigger(WORTHY_OF_IT_ALL, 18), trigger(WORTHY_OF_IT_ALL, 26), trigger(WORTHY_OF_IT_ALL, 29), trigger(WORTHY_OF_IT_ALL, 29), CLEAR]);
  });

  it('triggers the second Chorus group again when a loop on the second Chorus of Worthy Of It All wraps, not the first', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { play, lead, triggers } = await armedRig({ position: 40, playlist: NOVEMBER_8.id, cuePoints: WORTHY_OF_IT_ALL_CUE_POINTS });

    await play(8, 48);
    await play(1, 49);
    await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
    // Past the second Chorus's end at 64, Live wraps back to its start.
    await play(15, 48);

    expect(await triggers()).toEqual([trigger(WORTHY_OF_IT_ALL, 11), trigger(WORTHY_OF_IT_ALL, 11)]);
  });

  it('triggers the group of the Chorus the playhead is in on a jump landing and on Fire again, in Worthy Of It All', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { producer, play, lead, triggers } = await armedRig({ position: 40, playlist: NOVEMBER_8.id, cuePoints: WORTHY_OF_IT_ALL_CUE_POINTS });

    await play(8, 48);
    await play(16, 64);
    expect(await triggers()).toEqual([trigger(WORTHY_OF_IT_ALL, 11), trigger(WORTHY_OF_IT_ALL, 14)]);

    // From the third Chorus, a jump back to the second: the bar line after 64 is 68, so Live lands on
    // 48 and plays on a beat.
    await lead({ kind: 'jump', song: 1, section: 3 }, (snapshot) => snapshot.jump?.section === 3);
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(5, 49);
    expect((await triggers()).slice(2)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);

    producer.send({ kind: 'fire-again', target: 'propresenter' });
    await vi.waitFor(() => expect(pro!.triggers()).toHaveLength(4), { interval: 5 });

    expect((await triggers()).slice(2)).toEqual([trigger(WORTHY_OF_IT_ALL, 11), trigger(WORTHY_OF_IT_ALL, 11)]);
  });

  it('triggers a group a URL would have to encode, such as Chorus #2, by its index', async () => {
    setPro(await startFakeProPresenter());
    pro!.renameGroup(THERE_IS_FREEDOM, 'Chorus', 'Chorus #2');
    const named: CuePoint[] = [
      { name: '1 - Verse 1 (There Is Freedom)', time: 0 },
      { name: '1 - Chorus #2', time: 16 },
      { name: '1 - End', time: 32 },
    ];
    const { play, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id, cuePoints: named });

    await play(8, 16);

    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 6)]);
  });

  it('stays online when a trigger answers 403, then 404', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setPro(await startFakeProPresenter());
    pro!.answerTriggers(403, 404);
    const { producer, play, latest, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id });
    const start = producer.received.length;

    await play(8, 16);
    await play(16, 32);
    expect(await triggers()).toHaveLength(2);

    // The clock does not move, so no /version poll runs: one would put a row the triggers took offline
    // back online before the check. No snapshot after arming may show it offline either.
    expect(await latest()).toMatchObject({ connection: 'online', problems: [], arm: 'armed' });
    expect(producer.received.slice(start).map((snapshot) => proRow(snapshot)?.connection)).not.toContain('offline');
  });

  it('logs a trigger ProPresenter refuses and shows it on the row, until the next cue is answered', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    setPro(await startFakeProPresenter());
    pro!.answerTriggers(404);
    const { play, row, latest, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id });
    const refused = 'Trigger refused for There Is Freedom, pre chorus: ProPresenter answered 404.';

    await play(8, 16);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5)]);

    expect(await row((row) => row.state.includes(refused))).toMatchObject({ connection: 'online', problems: [], arm: 'armed', state: [refused] });
    expect(error).toHaveBeenCalledWith(`Setlist server: ProPresenter refused the trigger for There Is Freedom, pre chorus: it answered 404 to ${trigger(THERE_IS_FREEDOM, 5)}.`);

    // The Chorus's trigger is answered 204, and the line about the refused one goes.
    await play(16, 32);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5), trigger(THERE_IS_FREEDOM, 6)]);
    expect(await latest()).toMatchObject({ connection: 'online', problems: [], state: [] });
    expect(error.mock.calls.filter(([line]) => String(line).includes('refused the trigger'))).toHaveLength(1);
  });
});

// The lateness of each cue ProPresenter is handed, and of its acting on it: ProPresenter acts on a
// cue when it answers the cue's group trigger with a success. The log goes in the test's folder.
describe('the lateness of a cue', () => {
  // The log's lines, each parsed, but for its wall-clock time, or none while there is no file.
  const linesOf = async (path: string) =>
    (await readFile(path, 'utf8').catch(() => ''))
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => Object.fromEntries(Object.entries(JSON.parse(line) as Record<string, unknown>).filter(([key]) => key !== 'time')));
  // ProPresenter's line in the log for a section of the first song, There Is Freedom unless another is
  // given, that Live played into, with the index of the slide it triggered, if any.
  const lineFor = (section: string, lateMs: number, actedMs: number | null, title = 'There Is Freedom', slide?: number) => ({
    target: 'propresenter',
    song: 1,
    title,
    section,
    cause: 'played-into',
    ...(slide === undefined ? {} : { slide }),
    lateMs,
    actedMs,
  });

  it("acts on a cue when ProPresenter answers its trigger with a success, as the row's acted-on time and the line's actedMs", async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const { play, row } = await armedRig({ position: 8, playlist: OCTOBER_25.id, latenessLog: { path } });
    await pro!.streaming();

    // The trigger is held while the server's clock moves on 300 ms. Half a beat past the pre chorus at
    // 16: handed 250 ms late.
    pro!.hang();
    await play(8.5, 16.5);
    await vi.waitFor(() => expect(pro!.triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5)]), { interval: 5 });
    await rig!.advanceConnected(300);
    pro!.answer();

    expect((await row((row) => row.lateness.acted !== null)).lateness).toEqual({ last: 250, median: 250, acted: 550, actedMedian: 550 });
    await rig!.close();
    setRig(undefined);
    expect(await linesOf(path)).toEqual([lineFor('pre chorus', 250, 550, 'There Is Freedom', 5)]);
  });

  it.each([403, 404])("never acts on a cue whose trigger ProPresenter answers %i, whose line goes out with null, and the row's acted-on time is the next cue's", async (status) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setPro(await startFakeProPresenter());
    pro!.answerTriggers(status);
    const path = join(await newFolder(), 'cue-lateness.log');
    const { play, row, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id, latenessLog: { path } });

    // Half a beat past the pre chorus at 16, refused, and the refusal read before the next cue. Then
    // three quarters past the Chorus at 32, answered 204 at once: handed 375 ms late and acted on as
    // late.
    await play(8.5, 16.5);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5)]);
    await play(16.25, 32.75);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5), trigger(THERE_IS_FREEDOM, 6)]);

    expect((await row((row) => row.lateness.acted !== null)).lateness).toMatchObject({ last: 375, acted: 375, actedMedian: 375 });
    await rig!.close();
    setRig(undefined);
    expect(await linesOf(path)).toEqual([lineFor('pre chorus', 250, null, 'There Is Freedom', 5), lineFor('Chorus', 375, 375, 'There Is Freedom', 6)]);
  });

  it('never acts on a cue whose trigger gets no answer before ProPresenter goes offline, whose line goes out with null then', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const path = join(await newFolder(), 'cue-lateness.log');
    const { play, row, latest } = await armedRig({ position: 8, playlist: OCTOBER_25.id, latenessLog: { path } });
    await pro!.streaming();

    pro!.hang();
    await play(8.5, 16.5);
    await vi.waitFor(() => expect(pro!.triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5)]), { interval: 5 });
    pro!.dropStreams();
    await row((row) => row.connection === 'offline');

    await vi.waitFor(async () => expect(await linesOf(path)).toEqual([lineFor('pre chorus', 250, null, 'There Is Freedom', 5)]), { interval: 5 });
    expect((await latest()).lateness).toMatchObject({ last: 250, acted: null, actedMedian: null });
  });

  it('writes the line of a cue that triggers nothing, such as one of a song with no presentation, with null at the next cue', async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const noPresentation: CuePoint[] = [
      { name: '1 - Verse 1 (No Such Song)', time: 0 },
      { name: '1 - Chorus', time: 16 },
      { name: '1 - End', time: 32 },
    ];
    const { play, sent } = await armedRig({ position: 8, playlist: OCTOBER_25.id, cuePoints: noPresentation, latenessLog: { path } });

    // Half a beat past the Chorus at 16, then past the End.
    await play(8.5, 16.5);
    await play(16, 32.5);
    expect(await sent()).toEqual([]);

    await vi.waitFor(async () => expect(await linesOf(path)).toEqual([lineFor('Chorus', 250, null, 'No Such Song')]), { interval: 5 });
    await rig!.close();
    setRig(undefined);
    expect(await linesOf(path)).toEqual([lineFor('Chorus', 250, null, 'No Such Song'), lineFor('End', 250, null, 'No Such Song')]);
  });

  it('acts on the clear of a section with no group of its name, and of an End with neither an End nor an Ending group, on its section start as on a trigger', async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    // There Is Freedom's Ending group renamed, so its End has no group of its name either.
    setPro(await startFakeProPresenter());
    pro!.renameGroup(THERE_IS_FREEDOM, 'Ending', 'Coda');
    const { play, sent } = await armedRig({ position: 40, playlist: OCTOBER_25.id, cuePoints: SET, latenessLog: { path } });

    // Half a beat past the Outro at 48, which There Is Freedom has no group for, then past its End;
    // the fake answers each clear at once, so each is acted on as late as it was handed.
    await play(8.5, 48.5);
    expect(await sent()).toEqual([CLEAR]);
    await play(16, 64.5);
    expect(await sent()).toEqual([CLEAR, CLEAR]);

    await vi.waitFor(async () => expect(await linesOf(path)).toEqual([lineFor('Outro', 250, 250), lineFor('End', 250, 250)]), { interval: 5 });
  });

  it("acts on the clears of Ancient Gates' Turnaround, Interlude and End on their section starts", async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { play, sent } = await armedRig({ position: 20, playlist: NOVEMBER_8.id, cuePoints: NOVEMBER_8_CUE_POINTS, latenessLog: { path } });

    await play(4.5, 24.5);
    expect(await sent()).toEqual([CLEAR]);
    await play(8, 32.5);
    expect(await sent()).toEqual([CLEAR, CLEAR]);
    await play(8, 40.5);
    expect(await sent()).toEqual([CLEAR, CLEAR, CLEAR]);

    await vi.waitFor(async () =>
      expect(await linesOf(path)).toEqual([lineFor('Turnaround', 250, 250, 'Ancient Gates'), lineFor('Interlude', 250, 250, 'Ancient Gates'), lineFor('End', 250, 250, 'Ancient Gates')]), { interval: 5 },
    );
  });
});

describe('the slides inside a section', () => {
  async function slidesRig(position: number, { cuePoints = SLIDES_CUE_POINTS, latenessLog }: { cuePoints?: CuePoint[]; latenessLog?: { path: string } } = {}) {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    return armedRig({ position, playlist: NOVEMBER_8.id, cuePoints, latenessLog });
  }

  it('sends Verse 1 slide 1 at its start and slide 2 four bars in, and nothing between', async () => {
    const { play, triggers } = await slidesRig(8);

    await play(8, 16);
    await play(8, 24);
    await play(7, 31);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await play(1, 32);
    await play(8, 40);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 3's three slides over its 8 bars at its start, at bar 3 and at bar 5", async () => {
    const { play, triggers } = await slidesRig(104);

    await play(8, 112);
    await play(11, 123);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    await play(1, 124);
    await play(7, 131);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    await play(1, 132);
    await play(8, 140);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it('sends the three slides of a 2-bar Verse 3 on beats 0, 3 and 5, and the check notes it', async () => {
    const { play, latest, triggers } = await slidesRig(104, { cuePoints: SHORT_VERSE_3 });

    expect((await latest()).check).toEqual(
      matched('Ancient Gates: no group Intro, shows slide 1', 'Ancient Gates: 1 section Chorus 1, 3 groups', 'Ancient Gates: no group End, clears', 'Ancient Gates: Verse 3 has 3 slides in 2 bars, changed on beats'),
    );
    // The triggers received by each beat of the section, from beat 0 to beat 7.
    const byBeat: number[] = [];
    await play(8, 112);
    byBeat.push((await triggers()).length);
    for (let beat = 113; beat <= 119; beat += 1) {
      await play(1, beat);
      byBeat.push((await triggers()).length);
    }

    expect(byBeat).toEqual([1, 1, 1, 2, 2, 3, 3, 3]);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it("sends the three slides of Verse 3, the last section of Ancient Gates with no End, over the 8 bars to Holy Forever's first locator", async () => {
    const { play, triggers } = await slidesRig(104, { cuePoints: noEndThenHolyForever(144) });

    await play(8, 112);
    await play(11, 123);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    await play(1, 124);
    await play(7, 131);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    await play(1, 132);
    await play(11, 143);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
    // Holy Forever's Count Off has no group and comes before its first section with one, its Intro.
    await play(1, 144);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9), trigger(HOLY_FOREVER, 0)]);
  });

  it("sends the three slides of that Verse 3 on beats 0, 3 and 5 when Holy Forever's first locator is 2 bars after it, and the check notes it", async () => {
    const { play, latest, triggers } = await slidesRig(104, { cuePoints: noEndThenHolyForever(120) });

    expect((await latest()).check).toEqual(
      matched(
        'Ancient Gates: no group Intro, shows slide 1',
        'Ancient Gates: 1 section Chorus 1, 3 groups',
        'Ancient Gates: Verse 3 has 3 slides in 2 bars, changed on beats',
        'Holy Forever: no group Count Off, shows slide 1',
        'Holy Forever: meter not read yet',
        UNNAMED_11,
        UNNAMED_12,
      ),
    );
    // The triggers received by each beat of the section, from beat 0 to beat 7.
    const byBeat: number[] = [];
    await play(8, 112);
    byBeat.push((await triggers()).length);
    for (let beat = 113; beat <= 119; beat += 1) {
      await play(1, beat);
      byBeat.push((await triggers()).length);
    }

    expect(byBeat).toEqual([1, 1, 1, 2, 2, 3, 3, 3]);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it('gives that Verse 3 no length, and so no line, when Holy Forever, the next song, starts before it in an overlapping set', async () => {
    const { latest } = await slidesRig(4, { cuePoints: noEndThenHolyForever(100) });

    const { check } = await latest();
    expect(check.kind === 'not-checked' ? null : [...(check.kind === 'unmatched' ? check.problems : []), ...check.notes].filter((line) => line.startsWith('Ancient Gates: Verse 3'))).toEqual([]);
  });

  it('sends the slide for the landing once when the playhead moves back from Chorus 1 into the middle of Verse 1', async () => {
    const { next, play, triggers } = await slidesRig(84);

    // Verse 1 bar 6, past its change at bar 5.
    const moved = next((snapshot) => near(snapshot.position, 36));
    rig!.live.setPosition(36);
    await moved;
    await play(4, 40);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's first slide when the playhead is dragged back from its second slide into its first half", async () => {
    const { next, play, triggers } = await slidesRig(8);
    await play(8, 16);
    await play(8, 24);
    await play(8, 32);
    await play(4, 36);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);

    // A drag at the laptop back to Verse 1 bar 3, before its change at bar 5.
    const moved = next((snapshot) => near(snapshot.position, 24));
    rig!.live.setPosition(24);
    await moved;
    await play(4, 28);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 1)]);
  });

  it("sends nothing on a drag back while a jump waits, and the landing sends the jump's slide", async () => {
    const { lead, next, play, triggers } = await slidesRig(8);
    await play(8, 16);
    await play(8, 24);
    await play(8, 32);
    await play(4, 36);
    // A jump to Chorus 1 waits for the bar line on 40.
    await lead({ kind: 'jump', song: 1, section: 3 }, (snapshot) => snapshot.jump?.section === 3);
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });

    const moved = next((snapshot) => near(snapshot.position, 24));
    rig!.live.setPosition(24);
    await moved;
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    // The bar line on 40 makes the jump, onto Chorus 1's start.
    await play(16, 80);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 5)]);
  });

  it("sends Verse 3's first slide on each wrap of a brace set by hand inside it from its first slide's span into its second's", async () => {
    const { next, play, triggers } = await slidesRig(104);
    await play(8, 112);
    // A brace from 120 to 128, which matches no section: Verse 3's slides change on 124 and 132.
    const on = next((snapshot) => snapshot.loop !== null);
    rig!.live.setLoop({ on: true, start: 120, length: 8 });
    await on;
    await play(12.5, 124.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);

    await play(4, 120.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 7)]);
    await play(4, 124.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
  });

  it("drops a beat-split change a tapped jump's wait plays across, and the landing sends its own slide", async () => {
    const { lead, play, triggers } = await slidesRig(104, { cuePoints: SHORT_VERSE_3 });
    await play(8, 112);
    await play(0.5, 112.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);

    // The bar line after 112.5 is 116, so the change on beat 3, 115, comes while the jump waits.
    await lead({ kind: 'jump', song: 1, section: 1 }, (snapshot) => snapshot.jump?.section === 1);
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(3, 115.5);
    await play(1, 16.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 1)]);
  });

  it('sends the slide for where Live starts when it starts in the middle of Verse 1', async () => {
    const { next, triggers } = await slidesRig(84);
    const stopped = next((snapshot) => !snapshot.playing);
    rig!.live.setPlaying(false);
    await stopped;
    const moved = next((snapshot) => near(snapshot.position, 36));
    rig!.live.setPosition(36);
    await moved;
    expect(await triggers()).toEqual([]);

    const started = next((snapshot) => snapshot.playing);
    rig!.live.setPlaying(true);
    await started;

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 2)]);
  });

  it("sends Verse 1's change when Live starts less than a beat before it and reports the playhead moving on first", async () => {
    const { next, play, triggers } = await slidesRig(84);
    const stopped = next((snapshot) => !snapshot.playing);
    rig!.live.setPlaying(false);
    await stopped;
    // Parked in the last beat before the change at 32, then Live's song time moving on before its
    // report of the start, as a start may come.
    const parked = next((snapshot) => near(snapshot.position, 31.5));
    rig!.live.setPosition(31.5);
    await parked;
    const movedOn = next((snapshot) => near(snapshot.position, 32.2));
    rig!.live.setPosition(32.2);
    await movedOn;

    const started = next((snapshot) => snapshot.playing);
    rig!.live.setPlaying(true);
    await started;
    await play(14.8, 47);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
  });

  it('clears when Live starts in the middle of a section with no group after the first with one', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const { next, play, sent } = await armedRig({ position: 12, playlist: NOVEMBER_8.id, cuePoints: NOVEMBER_8_CUE_POINTS });
    await play(4, 16);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1)]);
    const stopped = next((snapshot) => !snapshot.playing);
    rig!.live.setPlaying(false);
    await stopped;
    // The middle of Ancient Gates' Turnaround, after its Verse 1.
    const moved = next((snapshot) => near(snapshot.position, 28));
    rig!.live.setPosition(28);
    await moved;

    const started = next((snapshot) => snapshot.playing);
    rig!.live.setPlaying(true);
    await started;

    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), CLEAR]);
  });

  it('sends the slide for the playhead on Fire again in the middle of Verse 1, armed or disarmed', async () => {
    const { producer, row, triggers } = await slidesRig(36);

    producer.send({ kind: 'fire-again', target: 'propresenter' });
    await vi.waitFor(() => expect(pro!.triggers()).toHaveLength(1), { interval: 5 });
    producer.send({ kind: 'disarm', target: 'propresenter' });
    await row((row) => row.arm === 'disarmed');
    producer.send({ kind: 'fire-again', target: 'propresenter' });
    await vi.waitFor(() => expect(pro!.triggers()).toHaveLength(2), { interval: 5 });

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 2), trigger(ANCIENT_GATES, 2)]);
  });

  it("sends nothing after the leader's Stop just before Verse 1's change, even when a report across the change comes before Live reports the stop", async () => {
    const { leader, next, play, triggers } = await slidesRig(8);
    await play(8, 16);
    await play(15, 31);

    // Live plays across the change at 32, but its report waits, as AbletonOSC's tick makes it, so the
    // server is told of it only after it has sent the stop.
    rig!.live.holdReplies();
    rig!.live.advance(2 * BEAT_MS);
    leader.send({ kind: 'stop' });
    await vi.waitFor(() => expect(rig!.received('/live/song/stop_playing')).toHaveLength(1), { interval: 5 });
    const stopped = next((snapshot) => !snapshot.playing);
    rig!.live.releaseReplies();
    await stopped;

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
  });

  it("stays armed through the frame of Verse 1's own change past the window", async () => {
    const { clock, play, latest, triggers } = await slidesRig(8);
    await pro!.streaming();
    await play(8, 16);
    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(ANCIENT_GATES, 1);

    await play(16, 32);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(ANCIENT_GATES, 2);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 1 / slide 2'), expect.any(String)] });
  });

  it("pauses on a press by hand of Verse 1's second slide before its change", async () => {
    const { clock, play, row, triggers } = await slidesRig(8);
    await pro!.streaming();
    await play(8, 16);
    await play(8, 24);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);

    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(ANCIENT_GATES, 2);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it("logs a line for Verse 1's change with its slide index, measured against its beat, and the row's lateness counts it", async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const { play, row, triggers } = await slidesRig(8, { latenessLog: { path } });

    // On Verse 1's start, answered before the change, then half a beat past its change at 32: handed
    // 250 ms late.
    await play(8, 16);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);
    await play(16.5, 32.5);

    expect((await row((row) => row.lateness.last === 250 && row.lateness.acted === 250)).lateness).toMatchObject({ last: 250, acted: 250 });
    await rig!.close();
    setRig(undefined);
    expect(await latenessLines(path)).toEqual([
      { target: 'propresenter', song: 1, title: 'Ancient Gates', section: 'Verse 1', cause: 'played-into', slide: 1, lateMs: 0, actedMs: 0 },
      { target: 'propresenter', song: 1, title: 'Ancient Gates', section: 'Verse 1', cause: 'played-into', slide: 2, lateMs: 250, actedMs: 250 },
    ]);
  });

  it('sends the bar-4 change on beat 16 of Verse 1 at 95 BPM, measured late against 95 BPM', async () => {
    const path = join(await newFolder(), 'cue-lateness.log');
    const { next, triggers } = await slidesRig(8, { latenessLog: { path } });
    const beatMs = 60_000 / 95;
    // Plays on for that many beats at 95 BPM, and waits for the playhead where Live then puts it.
    const playAt95 = async (beats: number, landsOn: number) => {
      const seen = next((snapshot) => near(snapshot.position, landsOn));
      rig!.live.advance(beats * beatMs);
      await seen;
    };
    rig!.live.setTempo(95);
    await playAt95(8, 16);
    await playAt95(15.5, 31.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);

    // Half a beat past 32 at 95 BPM is 316 ms.
    await playAt95(1, 32.5);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
    await rig!.close();
    setRig(undefined);
    expect((await latenessLines(path)).map(({ slide, lateMs }) => ({ slide, lateMs }))).toEqual([
      { slide: 1, lateMs: 0 },
      { slide: 2, lateMs: 316 },
    ]);
  });
});
