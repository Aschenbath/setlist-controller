import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import type { Connection, PreServiceCheck } from '../src/shared/snapshot.ts';
import { startFakeProPresenter } from './fake-propresenter.ts';
import { loaded, type LiveSetup } from './harness.ts';
import { ANCIENT_GATES, armedRig, BEAT_MS, beforePick, CHECKED_SET, CLEAR, closeAfterEach, fileCheck, folder, HOLY_FOREVER, JUMP, latenessLines, matched, near, newFolder, noEndThenHolyForever, NOVEMBER_8, pickedRig, press, pro, proRig, rig, sameCheck, setPro, setRig, SLIDES_CUE_POINTS, trigger, UNNAMED_11, UNNAMED_12, walkStopped, WORTHY_OF_IT_ALL, WORTHY_OF_IT_ALL_CUE_POINTS } from './propresenter-harness.ts';

// The ProPresenter target (test/propresenter-harness.ts): the slide timing file, the pickup start, a skip and a planned
// jump.

closeAfterEach();

// The slide timing file (slide-timing.ts): per-song exceptions to the even split, the bars each slide
// changes on, and to the name match, the group a section shows, each test writing its own file in its
// folder. November 8 from listNovember8(): Ancient Gates' Verse 3 is its group 5 (indexes 7, 8 and 9),
// and Holy Forever's groups 11 (index 21, 1 slide) and 12 (indexes 22 and 23) have no name and hold
// words.
describe('the slide timing file', () => {
  // Writes the slide timing file in the test's folder, as JSON or as the text given, and gives its path.
  async function timingFile(content: unknown): Promise<string> {
    const path = join(folder ?? (await newFolder()), 'slide-timing.json');
    await writeFile(path, typeof content === 'string' ? content : JSON.stringify(content));
    return path;
  }
  // An armed rig on November 8, with the slide timing file at that path, and the server's clock.
  // Given a lateness log, the server writes it there. setup is as for armedRig.
  async function timingRig(
    position: number,
    {
      cuePoints = SLIDES_CUE_POINTS,
      slideTiming,
      leadBeats,
      latenessLog,
      setup,
    }: { cuePoints?: CuePoint[]; slideTiming?: string; leadBeats?: number | 'default'; latenessLog?: { path: string }; setup?: Omit<LiveSetup, 'position'> } = {},
  ) {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const started = await armedRig({ position, playlist: NOVEMBER_8.id, cuePoints, slideTiming, leadBeats, latenessLog, setup });
    return {
      ...started,
      // Moves the server's clock on to `ms` after the clock time it read at `from`.
      async clockTo(from: number, ms: number) {
        await rig!.advanceConnected(from + ms - rig!.clock.now());
      },
    };
  }

  it("moves Ancient Gates Verse 3's slides to the bars its entry gives, a fractional one included, each with the lead, and none on the even split's", async () => {
    const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', occurrence: 1, changes: [2.5, 6] }] });
    const { play, triggers, clockTo } = await timingRig(104, { slideTiming, leadBeats: 'default' });
    await play(8, 112);
    const reported = rig!.clock.now();
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);

    // Verse 3 starts on beat 112; bar 2.5 is beat 122, and 2 beats before it is 120, 8 beats after the
    // report at 112.
    await clockTo(reported, 8 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    await clockTo(reported, 8 * BEAT_MS);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    // Across the even split's changes, on 124 and 132: nothing.
    await play(12, 124);
    await play(8, 132);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    // Bar 6 is beat 136, sent on 134, 2 beats after the report at 132.
    const atBar5 = rig!.clock.now();
    await clockTo(atBar5, 2 * BEAT_MS - 1);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    await clockTo(atBar5, 2 * BEAT_MS);
    await play(4.5, 136.5);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it("shows Holy Forever's unnamed group 12 for its Outro, which has no group of its name, on the even split, where it would clear, and the check drops the Outro's line and the group's note", async () => {
    const slideTiming = await timingFile({ 'Holy Forever': [{ section: 'Outro', occurrence: 1, group: 12 }] });
    const { play, sent, latest } = await timingRig(40, { cuePoints: HOLY_FOREVER_OUTRO, slideTiming });
    expect((await latest()).check).toEqual(matched(UNNAMED_11));

    await play(8, 48);
    await play(15, 63);
    expect(await sent()).toEqual([trigger(HOLY_FOREVER, 22)]);
    // 2 slides over the Outro's 8 bars: the second at bar 4, beat 64.
    await play(1, 64);
    await play(16, 80);

    expect(await sent()).toEqual([trigger(HOLY_FOREVER, 22), trigger(HOLY_FOREVER, 23), trigger(HOLY_FOREVER, 24)]);
  });

  it('names each entry that breaks a rule as a problem, with the song and the entry, in set order and file order, and checks an entry of a song outside the set by its title alone', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const verse3 = { section: 'Verse 3', occurrence: 1 };
    const slideTiming = await timingFile({
      'Ancient Gates': [
        { section: 'Verse 9', occurrence: 1, changes: [2, 4] },
        { section: 'Verse 3', occurrence: 2, changes: [2, 4] },
        { section: 'Verse 3', occurrence: 0, changes: [2, 4] },
        { section: 'Verse 3', occurrence: 1.5, changes: [2, 4] },
        verse3,
        { ...verse3, group: 0 },
        { ...verse3, group: 19 },
        { ...verse3, changes: '2, 4' },
        { ...verse3, changes: [4] },
        { ...verse3, changes: [6, 3] },
        { ...verse3, changes: [0, 4] },
        { ...verse3, changes: [4, 8] },
        { section: 'Verse 1', occurrence: 1, changes: [4] },
        { section: 'Verse 1', changes: [2] },
        { occurrence: 1, changes: [4] },
      ],
      'Holy Forever': [
        { section: 'Outro', occurrence: 1, group: 14 },
        { section: 'Outro', occurrence: 1, changes: [4] },
      ],
      // Joined after Ancient Gates' list, as its title matches under the name rule.
      'ancient  gates': { section: 'Verse 3' },
      // Not in the set, so only its title is checked, and the fake's library holds it.
      'Worthy Of It All': [{ section: 'No Such Section' }],
    });

    const { shown } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);

    expect(shown.check).toEqual(
      fileCheck({
        // Live sits in Ancient Gates, so Holy Forever's meter is not read, and none of its entries
        // breaks a rule that needs it.
        notes: ['Ancient Gates: no group End, clears', 'Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', 'Holy Forever: meter not read yet', UNNAMED_11, UNNAMED_12],
        problems: [
          'Ancient Gates: slide timing Verse 9 1, no section Verse 9',
          'Ancient Gates: slide timing Verse 3 2, the song has 1 section Verse 3',
          'Ancient Gates: slide timing Verse 3 0, occurrence must be a whole number from 1',
          'Ancient Gates: slide timing Verse 3 1.5, occurrence must be a whole number from 1',
          'Ancient Gates: slide timing Verse 3 1, needs changes, a group or a start',
          'Ancient Gates: slide timing Verse 3 1, no group 0, the presentation has 18',
          'Ancient Gates: slide timing Verse 3 1, no group 19, the presentation has 18',
          'Ancient Gates: slide timing Verse 3 1, changes must be a list of bars',
          'Ancient Gates: slide timing Verse 3 1, 1 change for 3 slides, needs 2',
          'Ancient Gates: slide timing Verse 3 1, changes must go up',
          "Ancient Gates: slide timing Verse 3 1, change 0 is outside the section's 8 bars",
          "Ancient Gates: slide timing Verse 3 1, change 8 is outside the section's 8 bars",
          'Ancient Gates: slide timing Verse 1 1, a second entry for the section, the first stands',
          'Ancient Gates: slide timing entry 15, needs a section',
          'Ancient Gates: slide timing must be a list of entries',
          'Holy Forever: slide timing Outro 1, no group 14, the presentation has 13',
          'Holy Forever: slide timing Outro 1, no group Outro for its changes',
        ],
      }),
    );
  });

  it('names a title that matches no song in the set or in the libraries, a typo of a song in the set included, as the file spells it', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const slideTiming = await timingFile({ 'Holy Forevr': [{ section: 'Outro', occurrence: 1, group: 12 }] });

    const { shown } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);

    expect(shown.check.kind === 'unmatched' ? shown.check.problems : []).toEqual(["Holy Forevr: slide timing for no song in the set or in ProPresenter's libraries"]);
  });

  it.each([
    { read: 'the list of libraries', path: '/v1/libraries' },
    { read: 'a library', path: '/v1/library/Default' },
  ])("asks again for $read when a Refresh finds it answering 500 once, so the slide timing file's titles are still checked", async ({ path }) => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const entries = [{ section: 'Outro', occurrence: 1, group: 12 }];
    const slideTiming = await timingFile({ 'Holy Forevr': entries });
    const { producer, row } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);
    await pro!.idle();
    // Another typo, so the row shows which check it holds.
    await writeFile(slideTiming, JSON.stringify({ 'Holy Forver': entries }));
    pro!.answerPath(path, 500);

    producer.send({ kind: 'refresh' });

    await row(({ check }) => check.kind === 'unmatched' && check.problems.includes("Holy Forver: slide timing for no song in the set or in ProPresenter's libraries"));
  });

  it("names the titles it could not check as one problem when ProPresenter's libraries cannot be read", async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    pro!.refuseLibraries(500);
    const slideTiming = await timingFile({
      'Holy Forevr': [{ section: 'Outro', occurrence: 1, group: 12 }],
      'Holy Forever': [{ section: 'Outro', occurrence: 1, group: 12 }],
      'There Is Freedom': [{ section: 'Bridge 1', group: 9 }],
    });

    const { shown } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);

    expect(shown.check.kind === 'unmatched' ? shown.check.problems : []).toEqual(["slide timing Holy Forevr, There Is Freedom: not checked, ProPresenter's libraries could not be read"]);
  });

  // The fake answers GET /v1/libraries with the recorded v1_libraries.json, the flat list the home
  // ProPresenter sends (setlist-controller#326).
  it('checks the title of a song outside the set against the recorded flat list of libraries, by its title alone, under the name rule', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const slideTiming = await timingFile({ 'there is  freedom': [{ section: 'No Such Section' }] });

    const { shown } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);

    expect(shown.check).toEqual(matched('Ancient Gates: no group End, clears', 'Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', 'Holy Forever: meter not read yet', UNNAMED_11, UNNAMED_12));
    expect(pro!.requests.map(({ path }) => path)).toContain('/v1/libraries');
  });

  it('reads no library when every title in the file is a song in the set', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const slideTiming = await timingFile({ 'holy  forever': [{ section: 'Outro', occurrence: 1, group: 12 }] });

    const { shown } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);
    await pro!.idle();

    expect(shown.check).toEqual(matched('Ancient Gates: no group End, clears', 'Holy Forever: meter not read yet', UNNAMED_11));
    expect(pro!.requests.map(({ path }) => path).filter((path) => path.startsWith('/v1/librar'))).toEqual([]);
  });

  it("sends Verse 3's even split when its entry's changes do not go up", async () => {
    const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', occurrence: 1, changes: [6, 3] }] });
    const { play, triggers } = await timingRig(104, { slideTiming });

    await play(8, 112);
    await play(11, 123);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    await play(1, 124);
    await play(7, 131);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    await play(1, 132);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it("takes the changes of Verse 3, the last section of Ancient Gates with no End, on the 8 bars to Holy Forever's first locator, with no problem", async () => {
    const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', occurrence: 1, changes: [2, 6] }] });
    const { play, latest, triggers } = await timingRig(104, { cuePoints: noEndThenHolyForever(144), slideTiming });

    expect((await latest()).check).toEqual(
      matched('Ancient Gates: no group Intro, shows slide 1', 'Ancient Gates: 1 section Chorus 1, 3 groups', 'Holy Forever: no group Count Off, shows slide 1', 'Holy Forever: meter not read yet', UNNAMED_11, UNNAMED_12),
    );
    // Bar 2 is beat 120 and bar 6 beat 136; the even split's 124 and 132 send nothing.
    await play(8, 112);
    await play(7, 119);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    await play(1, 120);
    await play(15, 135);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    await play(1, 136);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it("still shows only slide 1 of the last section of the set's last song with no End, and its entry's changes are a problem", async () => {
    const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', occurrence: 1, changes: [2, 6] }] });
    const { play, latest, triggers } = await timingRig(104, { cuePoints: SLIDES_CUE_POINTS.slice(0, 5), slideTiming });

    expect((await latest()).check).toEqual(
      fileCheck({ problems: ['Ancient Gates: slide timing Verse 3 1, changes on a section with no end'], notes: ['Ancient Gates: no group Intro, shows slide 1', 'Ancient Gates: 1 section Chorus 1, 3 groups'] }),
    );
    await play(8, 112);
    await play(32, 144);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
  });

  it("still clears for the Outro when its entry's group is past the presentation's groups", async () => {
    const slideTiming = await timingFile({ 'Holy Forever': [{ section: 'Outro', occurrence: 1, group: 14 }] });
    const { play, sent } = await timingRig(40, { cuePoints: HOLY_FOREVER_OUTRO, slideTiming });

    await play(8, 48);

    expect(await sent()).toEqual([CLEAR]);
  });

  it('checks as with no file when the file at the path is missing', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();

    const { shown } = await pickedRig(NOVEMBER_8.id, HOLY_FOREVER_OUTRO, join(await newFolder(), 'no-such-slide-timing.json'));

    expect(shown.check).toEqual(matched('Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', UNNAMED_11, UNNAMED_12));
  });

  it('names a file that is not valid JSON as one problem, and the cues use the even split', async () => {
    const slideTiming = await timingFile('{ "Ancient Gates": [{ "section": "Verse 3", "changes": [2.5, 6] }]');
    const { play, triggers, row } = await timingRig(104, { slideTiming });

    // A check that runs before the fake ProPresenter answers the playlist's read says the playlist
    // could not be read, as well as the file's problem, so the row is read once that check is past.
    const shown = await row((row) => row.check.kind === 'unmatched' && row.check.problems.length > 0 && !row.check.problems.includes('no playlist picked') && !row.check.problems.some((problem) => problem.endsWith('could not be read from ProPresenter')));
    expect(shown.check.kind === 'unmatched' && shown.check.problems).toEqual([expect.stringMatching(new RegExp(`^slide timing file ${escaped(slideTiming)}: is not valid JSON: .+`))]);
    await play(8, 112);
    await play(12, 124);
    await play(8, 132);

    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)]);
  });

  it('names a file whose top level is a list as one problem, after the no playlist picked problem', async () => {
    const slideTiming = await timingFile([{ section: 'Verse 3', changes: [2.5, 6] }]);
    const { row } = await proRig({ cuePoints: CHECKED_SET, slideTiming });

    const problem = `slide timing file ${slideTiming}: must be an object of songs, and its top level is a list`;
    const shown = await row((row) => row.check.kind !== 'not-checked');

    expect(shown.check).toEqual(fileCheck({ problems: ['no playlist picked', problem] }));
  });

  it('picks up an edit to the file on Refresh, with nothing to restart, and a second edit that breaks the entry on the next Refresh', async () => {
    const slideTiming = join(await newFolder(), 'slide-timing.json');
    const { play, sent, row, leader, next } = await timingRig(40, { cuePoints: HOLY_FOREVER_OUTRO, slideTiming });
    await row(sameCheck(matched('Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', UNNAMED_11, UNNAMED_12)));

    await timingFile({ 'Holy Forever': [{ section: 'Outro', occurrence: 1, group: 12 }] });
    leader.send({ kind: 'refresh' });
    await row(sameCheck(matched(UNNAMED_11)));
    await play(8, 48);
    expect(await sent()).toEqual([trigger(HOLY_FOREVER, 22)]);

    await timingFile({ 'Holy Forever': [{ section: 'Outro', occurrence: 1, group: 99 }] });
    leader.send({ kind: 'refresh' });
    await row(
      sameCheck(
        fileCheck({ problems: ['Holy Forever: slide timing Outro 1, no group 99, the presentation has 13'], notes: ['Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', UNNAMED_11, UNNAMED_12] }),
      ),
    );
    const back = next((snapshot) => near(snapshot.position, 40));
    rig!.live.setPosition(40);
    await back;
    await play(8, 48);

    expect((await sent()).at(-1)).toBe(CLEAR);
  });
  // A slide timing entry's start: slide 1 of its section goes up that many bars before the section's
  // start, less the lead, for a sung line that starts on a pickup.
  describe('the pickup start', () => {
    it("names a start of 0, a start of 1 with no lead, a start that is not a number, and one that passes Verse 1's last change as problems, in file order", async () => {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      // Verse 1, from 0 to 32, shows its 2 slides on the even split, the second on bar 4, beat 16;
      // Verse 3 starts on 32, so a start of -5 lands on beat 12 and one of -3 on beat 20.
      const slideTiming = await timingFile({
        'Ancient Gates': [
          { section: 'Verse 3', start: 0 },
          { section: 'Verse 3', start: -5 },
          { section: 'Verse 3', start: 1 },
          { section: 'Verse 3', start: '-1' },
        ],
        // Holy Forever's meter is not read yet, and a start above 0 with no lead is named all the same.
        'Holy Forever': [
          { section: 'Outro', start: -1 },
          { section: 'Verse 1', start: 0.5 },
        ],
      });

      const { shown } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);

      expect(shown.check).toEqual(
        fileCheck({
          notes: ['Ancient Gates: no group End, clears', 'Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', 'Holy Forever: meter not read yet', UNNAMED_11, UNNAMED_12],
          problems: [
            'Ancient Gates: slide timing Verse 3 1, start must be a number of bars other than 0',
            "Ancient Gates: slide timing Verse 3 1, start -5 passes Verse 1's last change",
            'Ancient Gates: slide timing Verse 3 1, start 1 holds slide 1 back past the lead, at most 0 bars',
            'Ancient Gates: slide timing Verse 3 1, start must be a number of bars other than 0',
            'Holy Forever: slide timing Outro 1, no group Outro for its start',
            'Holy Forever: slide timing Verse 1 1, start 0.5 holds slide 1 back past the lead, at most 0 bars',
          ],
        }),
      );
    });

    it('takes a start above 0 up to the 2-beat lead, and names one past the lead and one not before slide 2 as problems', async () => {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      // Verse 3, from 32 to 64, shows 3 slides; half a bar is the 2-beat lead in 4/4.
      const slideTiming = await timingFile({
        'Ancient Gates': [
          { section: 'Verse 3', start: 0.75 },
          { section: 'Verse 3', changes: [0.25, 4], start: 0.5 },
          { section: 'Verse 3', start: 0.5 },
        ],
      });
      const started = await proRig({ cuePoints: TIMING_CHECKED, slideTiming, leadBeats: 'default' });
      await started.row((row) => row.connection === 'online' && (row.pick?.options.length ?? 0) > 0 && beforePick(row));
      started.producer.send({ kind: 'pick', target: 'propresenter', choice: NOVEMBER_8.id });

      const shown = await started.row((row) => row.pick?.picked?.id === NOVEMBER_8.id && row.check.kind !== 'not-checked' && !beforePick(row));

      expect(shown.check).toEqual(
        fileCheck({
          notes: ['Ancient Gates: no group End, clears', 'Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', 'Holy Forever: meter not read yet', UNNAMED_11, UNNAMED_12],
          problems: [
            'Ancient Gates: slide timing Verse 3 1, start 0.75 holds slide 1 back past the lead, at most 0.5 bars',
            'Ancient Gates: slide timing Verse 3 1, start 0.5 is not before slide 2, at 0.25 bars',
          ],
        }),
      );
    });

    it("names, in 3/4, a start past the lead by the most it may be, rounded down, a start not before a 1-slide section's end, and one that passes a held-back slide 1 of the section before", async () => {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      // In 3/4 a bar is 3 beats, so the 2-beat lead is 0.666 bars, rounded down. Verse 1, from 0 to 32,
      // shows group 1, of 1 slide, held back half a bar to beat 1.5; a start of -10.25 on Verse 3, from
      // 32, lands on beat 1.25, before it. Verse 2 is 1 beat long, so half a bar is past its end.
      const cuePoints: CuePoint[] = [
        { name: '1 - Verse 1 (Ancient Gates)', time: 0 },
        { name: '1 - Verse 3', time: 32 },
        { name: '1 - Verse 2', time: 64 },
        { name: '1 - Chorus 1', time: 65 },
        { name: '1 - End', time: 97 },
      ];
      const slideTiming = await timingFile({
        'Ancient Gates': [
          { section: 'Verse 1', group: 1, start: 0.5 },
          { section: 'Verse 3', start: -10.25 },
          { section: 'Verse 2', group: 1, changes: [], start: 0.5 },
          { section: 'Chorus 1', start: 0.667 },
        ],
      });
      const started = await proRig({ cuePoints, slideTiming, leadBeats: 'default', setup: { playing: false, position: 8, signature: { numerator: 3, denominator: 4 } } });
      await started.row((row) => row.connection === 'online' && (row.pick?.options.length ?? 0) > 0 && beforePick(row));
      started.producer.send({ kind: 'pick', target: 'propresenter', choice: NOVEMBER_8.id });

      const shown = await started.row((row) => row.pick?.picked?.id === NOVEMBER_8.id && row.check.kind !== 'not-checked' && !beforePick(row));

      expect(shown.check.kind === 'unmatched' ? shown.check.problems.filter((line) => line.includes('slide timing')) : []).toEqual([
        // The broken entry is ignored whole, so Verse 2 falls back to its own group, of 2 slides.
        'Ancient Gates: Verse 2 has 2 slides in 1 beat, needs a slide timing entry',
        "Ancient Gates: slide timing Verse 3 1, start -10.25 passes Verse 1's last change",
        "Ancient Gates: slide timing Verse 2 1, start 0.5 is not before the section's end, at 0.333 bars",
        'Ancient Gates: slide timing Chorus 1 1, start 0.667 holds slide 1 back past the lead, at most 0.666 bars',
      ]);
    });

    it('takes an entry with only a start, which lands after the section before its last change', async () => {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      // Verse 3 starts on 32, so a start of -2 lands on 24, after Verse 1's change on 16.
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: -2 }] });

      const { shown } = await pickedRig(NOVEMBER_8.id, TIMING_CHECKED, slideTiming);

      expect(shown.check).toEqual(matched('Ancient Gates: no group End, clears', 'Holy Forever: no group Outro, clears', 'Holy Forever: no group End, clears', 'Holy Forever: meter not read yet', UNNAMED_11, UNNAMED_12));
    });

    it("sends Ancient Gates Verse 3's first slide half a bar before its start less 2 beats, not again on its downbeat, and its next change with the 2-beat lead", async () => {
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: -0.5 }] });
      const { play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const reported = rig!.clock.now();

      // Verse 3 starts on 112; half a bar before it is 110, and 2 beats before that 108, 4 beats after
      // the report at 104.
      await clockTo(reported, 4 * BEAT_MS - 1);
      expect(await triggers()).toEqual([]);
      await clockTo(reported, 4 * BEAT_MS);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await play(4, 108);
      await play(4.5, 112.5);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      // Verse 3's second slide, on the even split's bar 3, beat 124, goes on 122.
      const downbeat = rig!.clock.now();
      await clockTo(downbeat, 9.5 * BEAT_MS - 1);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await clockTo(downbeat, 9.5 * BEAT_MS);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    });

    it("sends Verse 3's first slide 2 beats before its downbeat when its entry's start is 0", async () => {
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: 0 }] });
      const { play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const reported = rig!.clock.now();

      await clockTo(reported, 6 * BEAT_MS - 1);
      expect(await triggers()).toEqual([]);
      await clockTo(reported, 6 * BEAT_MS);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    });

    it("holds Verse 3's first slide back to its downbeat when its entry's start is half a bar, the 2-beat lead, and sends it once", async () => {
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: 0.5 }] });
      const { play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const reported = rig!.clock.now();

      // Verse 3 starts on 112, 8 beats after the report at 104: half a bar after it less 2 beats is 112
      // itself, so nothing goes on 110, where the lead alone would send it.
      await clockTo(reported, 8 * BEAT_MS - 1);
      expect(await triggers()).toEqual([]);
      await clockTo(reported, 8 * BEAT_MS);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await play(8.5, 112.5);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      // Verse 3's second slide, on the even split's bar 3, beat 124, goes on 122.
      const downbeat = rig!.clock.now();
      await clockTo(downbeat, 9.5 * BEAT_MS - 1);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await clockTo(downbeat, 9.5 * BEAT_MS);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    });

    it("sends Verse 3's held-back first slide once, logged on time, when Live reports its downbeat before the send, and its second slide the lead early", async () => {
      const path = join(await newFolder(), 'cue-lateness.log');
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: 0.5 }] });
      const { play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default', latenessLog: { path } });
      await play(4, 104);
      // One report from 104 to a quarter beat past Verse 3's downbeat on 112, with the server's clock
      // short of the send on 112: the section's cue sends slide 1, due on 112, a quarter beat late.
      await play(8.25, 112.25);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      // The second slide, on 124, goes on 122, 9.75 beats after the report.
      const reported = rig!.clock.now();
      await clockTo(reported, 9.75 * BEAT_MS - 1);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await clockTo(reported, 9.75 * BEAT_MS);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
      await rig!.close();
      setRig(undefined);

      expect((await latenessLines(path)).filter(({ slide }) => slide === 7).map(({ section, lateMs }) => ({ section, lateMs }))).toEqual([{ section: 'Verse 3', lateMs: 125 }]);
    });

    it("brings Verse 3's held-back first slide back on the wrap of its own loop, not the lead before it, and once", async () => {
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: 0.5 }] });
      const { play, lead, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      await clockTo(rig!.clock.now(), 8 * BEAT_MS);
      await play(8.5, 112.5);
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 4);
      // Across slide 8, on 124, to 128, and across slide 9, on 132, to 140.
      await play(15.5, 128);
      await play(12, 140);
      const once = [trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8), trigger(ANCIENT_GATES, 9)];
      expect(await triggers()).toEqual(once);

      // The loop wraps on 144, 4 beats after the report at 140; held back half a bar, slide 1 goes on
      // the wrap itself, where the lead alone would send it on 142.
      const reported = rig!.clock.now();
      await clockTo(reported, 4 * BEAT_MS - 1);
      expect(await triggers()).toEqual(once);
      await clockTo(reported, 4 * BEAT_MS);
      expect(await triggers()).toEqual([...once, trigger(ANCIENT_GATES, 7)]);
      // Across the wrap to half a beat into Verse 3: nothing again, and slide 8, on 124, on 122.
      await play(4.5, 112.5);
      expect(await triggers()).toEqual([...once, trigger(ANCIENT_GATES, 7)]);
      await clockTo(rig!.clock.now(), 9.5 * BEAT_MS);

      expect(await triggers()).toEqual([...once, trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    });

    it("keeps a 1-beat Turnaround's clear before Verse 2's held-back first slide, which goes right after it", async () => {
      const cuePoints: CuePoint[] = [
        { name: '1 - Intro (Ancient Gates)', time: 0 },
        { name: '1 - Verse 1', time: 16 },
        { name: '1 - Turnaround', time: 24 },
        { name: '1 - Verse 2', time: 25 },
        { name: '1 - End', time: 57 },
      ];
      // A quarter bar holds Verse 2's slide 1 to 26, due on 24, the Turnaround's downbeat: with no start
      // it would be due on 23 and keep the clear, so held back later it keeps it too.
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 2', start: 0.25 }] });
      const { play, sent, clockTo } = await timingRig(12, { cuePoints, slideTiming, leadBeats: 'default' });
      await play(4, 16);
      await clockTo(rig!.clock.now(), 8 * BEAT_MS);
      expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2)]);
      await play(8.5, 24.5);

      expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), trigger(ANCIENT_GATES, 2), CLEAR, trigger(ANCIENT_GATES, 3)]);
    });

    it("sends Verse 3's held-back first slide at once, unmeasured, on a start mid-section before its beat", async () => {
      const path = join(await newFolder(), 'cue-lateness.log');
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: 0.5 }] });
      const { next, play, triggers } = await timingRig(100, { slideTiming, leadBeats: 'default', latenessLog: { path } });
      const stopped = next((snapshot) => !snapshot.playing);
      rig!.live.setPlaying(false);
      await stopped;
      // Parked on 113, a beat into Verse 3, before slide 1's beat on 114.
      const parked = next((snapshot) => near(snapshot.position, 113));
      rig!.live.setPosition(113);
      await parked;
      const started = next((snapshot) => snapshot.playing);
      rig!.live.setPlaying(true);
      await started;
      await vi.waitFor(async () => expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]));
      // Playing on across slide 1's beat, 114, sends nothing again.
      await play(2, 115);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await rig!.close();
      setRig(undefined);

      expect((await latenessLines(path)).map(({ slide, lateMs, unmeasured }) => ({ slide, lateMs, unmeasured }))).toEqual([{ slide: 7, lateMs: null, unmeasured: 'not-played-across' }]);
    });

    it("logs Verse 3's held-back first slide against its own beat less the lead when Live first reports Verse 3 past that beat", async () => {
      const path = join(await newFolder(), 'cue-lateness.log');
      // An eighth of a bar holds slide 1 to 112.5, due on 110.5.
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: 0.125 }] });
      const { play, triggers } = await timingRig(100, { slideTiming, leadBeats: 'default', latenessLog: { path } });
      await play(4, 104);
      await play(8.75, 112.75);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await rig!.close();
      setRig(undefined);

      // Reported on 112.75, 2.25 beats after 110.5.
      expect((await latenessLines(path)).map(({ slide, lateMs }) => ({ slide, lateMs }))).toEqual([{ slide: 7, lateMs: 1125 }]);
    });

    it("logs the wrap of a brace set by hand from Verse 3's start into Verse 4 against the brace's end less the lead, with no held-back shift", async () => {
      const path = join(await newFolder(), 'cue-lateness.log');
      // Verse 3, 8 beats from 112, shows slides 7 to 9 on beats 112 (held to 114), 115 and 117; Verse 4
      // from 120 shows slide 10.
      const cuePoints: CuePoint[] = [...SLIDES_CUE_POINTS.slice(0, 5), { name: '1 - Verse 4', time: 120 }, { name: '1 - End', time: 152 }];
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: 0.5 }] });
      const { next, play, triggers, clockTo } = await timingRig(100, { cuePoints, slideTiming, leadBeats: 'default', latenessLog: { path } });
      await play(4, 104);
      await clockTo(rig!.clock.now(), 8 * BEAT_MS);
      await play(8.5, 112.5);
      // A brace from 112 to 124, into Verse 4, so its wrap is no loop on Verse 3 itself, and slide 1 goes
      // the lead before 124, on 122.
      const on = next((snapshot) => snapshot.loop !== null);
      rig!.live.setLoop({ on: true, start: 112, length: 12 });
      await on;
      await play(3, 115.5);
      await play(2, 117.5);
      await play(3, 120.5);
      // To half a beat before the send on 122, then across the wrap to a quarter beat past it, with the
      // server's clock still short of the send.
      await play(1, 121.5);
      await play(2.75, 112.25);
      expect((await triggers()).slice(-2)).toEqual([trigger(ANCIENT_GATES, 10), trigger(ANCIENT_GATES, 7)]);
      await rig!.close();
      setRig(undefined);

      // The wrap on 124 was due on 122, 2.25 beats before the report.
      expect((await latenessLines(path)).at(-1)).toMatchObject({ cause: 'loop', slide: 7, lateMs: 1125 });
    });

    it("sends Verse 3's first slide 2 beats before its downbeat when its entry's start passes Chorus 1's last change", async () => {
      // Chorus 1, from 80 to 112, changes on 96; a start of -5 lands on 92.
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: -5 }] });
      const { play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const reported = rig!.clock.now();

      await clockTo(reported, 6 * BEAT_MS - 1);
      expect(await triggers()).toEqual([]);
      await clockTo(reported, 6 * BEAT_MS);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    });

    it("logs Verse 3's first slide, played into on its downbeat with no send early, as late against its pickup less the lead", async () => {
      const path = join(await newFolder(), 'cue-lateness.log');
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: -0.5 }] });
      const { play, triggers } = await timingRig(100, { slideTiming, leadBeats: 'default', latenessLog: { path } });
      await play(4, 104);
      // One report from 104 across the pickup on 110 to a quarter beat past Verse 3's downbeat: due on
      // 108, 4.25 beats before it.
      await play(8.25, 112.25);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await rig!.close();
      setRig(undefined);

      expect((await latenessLines(path)).map(({ section, slide, lateMs }) => ({ section, slide, lateMs }))).toEqual([{ section: 'Verse 3', slide: 7, lateMs: 2125 }]);
    });

    // Holy Forever from listNovember8() in 4/4 with its choruses 8 bars each, as in the 8 November set:
    // Chorus 1 (slides 9 and 10) three times and Chorus 2 (16 and 17) twice, after Verse 1 (1 to 4) and
    // Verse 2 (11 to 14), each with a pickup start of half a bar.
    const HOLY_FOREVER_CHORUSES: CuePoint[] = [
      { name: '1 - Intro (Holy Forever)', time: 0 },
      { name: '1 - Verse 1', time: 16 },
      { name: '1 - Chorus 1', time: 48 },
      { name: '1 - Verse 2', time: 80 },
      { name: '1 - Chorus 1', time: 112 },
      { name: '1 - Chorus 2', time: 144 },
      { name: '1 - Chorus 1', time: 176 },
      { name: '1 - Chorus 2', time: 208 },
      { name: '1 - End', time: 240 },
    ];
    const HOLY_FOREVER_PICKUPS = {
      'Holy Forever': [
        { section: 'Chorus 1', occurrence: 1, start: -0.5 },
        { section: 'Chorus 1', occurrence: 2, start: -0.5 },
        { section: 'Chorus 1', occurrence: 3, start: -0.5 },
        { section: 'Chorus 2', occurrence: 1, start: -0.5 },
        { section: 'Chorus 2', occurrence: 2, start: -0.5 },
      ],
    };

    it("sends each of Holy Forever's choruses' first slide at its start plus its pickup less 2 beats at 72 BPM, and not again on the downbeat, while Verse 2 keeps the 2-beat lead", async () => {
      const slideTiming = await timingFile(HOLY_FOREVER_PICKUPS);
      const { next, sent, clockTo } = await timingRig(8, { cuePoints: HOLY_FOREVER_CHORUSES, slideTiming, leadBeats: 'default' });
      const beatMs = 60_000 / 72;
      rig!.live.setTempo(72);
      let at = 8;
      const playTo = async (to: number) => {
        const seen = next((snapshot) => near(snapshot.position, to));
        rig!.live.advance((to - at) * beatMs);
        at = to;
        await seen;
      };
      // What ProPresenter gets from a report on `report`, just before `beats` later on the server's
      // clock and on it.
      const sentFrom = async (report: number, beats: number) => {
        await playTo(report);
        const reported = rig!.clock.now();
        const before = (await sent()).length;
        await clockTo(reported, beats * beatMs - 1);
        const early = (await sent()).slice(before);
        await clockTo(reported, beats * beatMs);
        return { early, on: (await sent()).slice(before) };
      };

      // Verse 2 on 80 goes 2 beats before it, on 78.
      expect(await sentFrom(72, 6)).toEqual({ early: [], on: [trigger(HOLY_FOREVER, 11)] });
      for (const [chorus, slide] of [
        [112, 9],
        [144, 16],
        [176, 9],
        [208, 16],
      ] as const) {
        // The pickup is 2 beats before the chorus, sent 2 beats before that: 4 beats after a report 8
        // beats before the chorus.
        expect(await sentFrom(chorus - 8, 4)).toEqual({ early: [], on: [trigger(HOLY_FOREVER, slide)] });
        const before = (await sent()).length;
        await playTo(chorus - 1);
        await playTo(chorus + 0.5);
        expect((await sent()).slice(before)).toEqual([]);
      }
    });

    it("sends Holy Forever's first Chorus 1's first slide at its pickup less 2 beats when played into from Verse 1", async () => {
      const slideTiming = await timingFile(HOLY_FOREVER_PICKUPS);
      const { play, sent, clockTo } = await timingRig(32, { cuePoints: HOLY_FOREVER_CHORUSES, slideTiming, leadBeats: 'default' });
      await play(8, 40);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      // Chorus 1 on 48, its pickup on 46, sent on 44.
      await clockTo(reported, 4 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, 4 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 9)]);
      await play(8.5, 48.5);

      expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 9)]);
    });

    // Ancient Gates on SLIDES_CUE_POINTS with Verse 3, on 112, starting half a bar early: its first
    // slide's pickup is on 110, sent on 108.
    const VERSE_3_PICKUP = { 'Ancient Gates': [{ section: 'Verse 3', start: -0.5 }] };

    it("sends Verse 3's first slide on a drag forward inside Chorus 1 across its pickup, and not again on its downbeat", async () => {
      // A bar early: the pickup on 108, sent on 106, and a drag from 104 to 109, before 110, where
      // Verse 3's first slide would go with no start.
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: -1 }] });
      const { next, play, triggers } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const dragged = next((snapshot) => near(snapshot.position, 109));
      rig!.live.setPosition(109);
      await dragged;
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await play(3.5, 112.5);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    });

    it("keeps Verse 3's first slide, sent for its pickup, as the screen's between the pickup and the downbeat: Fire again sends it, the downbeat does not, and its next change still goes", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { producer, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      await clockTo(rig!.clock.now(), 4 * BEAT_MS);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      // A report on 111, past the pickup and 3 beats off the prediction, looks ahead again from it.
      await play(7, 111);
      const reported = rig!.clock.now();
      producer.send({ kind: 'fire-again', target: 'propresenter' });
      await vi.waitFor(async () => expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 7)]), { interval: 5 });

      // Verse 3's second slide, on 124, goes on 122, 11 beats after the report, with no report between.
      await clockTo(reported, 11 * BEAT_MS - 1);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 7)]);
      await clockTo(reported, 11 * BEAT_MS);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
      await play(1.5, 112.5);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 8)]);
    });

    it("sends Verse 3's first slide on the report that plays across its pickup with a leadBeats of 0, and not again on its downbeat", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { play, triggers } = await timingRig(100, { slideTiming, leadBeats: 0 });
      await play(4, 104);
      await play(5.5, 109.5);
      expect(await triggers()).toEqual([]);
      await play(1, 110.5);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await play(2, 112.5);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
    });

    it("sends Verse 3's first slide at once on a jump landing and on Fire again, with no earlier start", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { lead, producer, play, triggers } = await timingRig(8, { slideTiming, leadBeats: 'default' });
      await play(2.5, 10.5);
      const before = (await triggers()).length;
      // The bar line after 10.5 is 12, where Live lands the jump on Verse 3, at 112.
      await lead({ kind: 'jump', song: 1, section: 4 }, (snapshot) => snapshot.jump?.section === 4);
      await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
      await play(2, 112.5);
      expect((await triggers()).slice(before)).toEqual([trigger(ANCIENT_GATES, 7)]);
      producer.send({ kind: 'fire-again', target: 'propresenter' });

      await vi.waitFor(async () => expect((await triggers()).slice(before)).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 7)]), { interval: 5 });
    });

    it("sends Verse 3's first slide at once on a start mid-section", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { next, triggers } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      const stopped = next((snapshot) => !snapshot.playing);
      rig!.live.setPlaying(false);
      await stopped;
      const parked = next((snapshot) => near(snapshot.position, 116));
      rig!.live.setPosition(116);
      await parked;
      const before = (await triggers()).length;
      const started = next((snapshot) => snapshot.playing);
      rig!.live.setPlaying(true);
      await started;
      await new Promise((r) => setTimeout(r, 200));
      console.log('DBG played', JSON.stringify((await triggers()).slice(before)), JSON.stringify(rig!.live.received.filter((m) => !m.address.includes('version')).map((m) => [m.address, ...m.args]).slice(-8)), JSON.stringify(rig!.server && 0));

      await vi.waitFor(async () => expect((await triggers()).slice(before)).toEqual([trigger(ANCIENT_GATES, 7)]), { interval: 5 });
    });

    // A bar seek while stopped moves the playhead across sections and sends nothing, and Play from the
    // parked bar is a start mid-section (setlist-controller#60).
    it("sends nothing on bar seeks while stopped, and Verse 3's first slide at once on Play from a bar parked inside it", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { leader, next, triggers } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      const stopped = next((snapshot) => !snapshot.playing);
      leader.send({ kind: 'stop' });
      await stopped;

      const inChorus = next((snapshot) => near(snapshot.position, 92));
      leader.send({ kind: 'seek', beat: 92.6 });
      await inChorus;
      const inVerse3 = next((snapshot) => near(snapshot.position, 116));
      leader.send({ kind: 'seek', beat: 115.2 });
      await inVerse3;
      await rig!.advanceConnected(1000);
      expect(await triggers()).toEqual([]);

      const started = next((snapshot) => snapshot.playing);
      leader.send({ kind: 'play' });
      await started;

      await vi.waitFor(async () => expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]), { interval: 5 });
    });

    // The leader's Loop press in Chorus 1's last fraction of a beat, after Verse 3's first slide went
    // early for its pickup: the press sends the wrap's slide over it, and Live, its playhead already
    // past 112 when the loop reaches it, plays on into Verse 3 without wrapping.
    it("sends Verse 3's first slide back on its downbeat when the leader's Loop press reaches Live after its playhead passed Chorus 1's end, with a pickup start", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { leader, next, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      let reported = rig!.clock.now();
      await clockTo(reported, 4 * BEAT_MS + 100);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await play(7.8, 111.8);
      reported = rig!.clock.now();
      await clockTo(reported, 0.1 * BEAT_MS);

      // Live plays on to 112.05 with its reports held, then takes the press there.
      rig!.live.holdReplies();
      rig!.live.advance(0.25 * BEAT_MS);
      leader.send({ kind: 'loop' });
      await vi.waitFor(() => expect(rig!.received('/live/song/set/loop')).toHaveLength(1), { interval: 5 });
      // The press braces Chorus 1 from the report at 111.8, so the wrap's slide went at once.
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5)]);
      const looped = next((snapshot) => snapshot.loop?.section?.section === 3);
      rig!.live.releaseReplies();
      await looped;
      await play(0.45, 112.5);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 7)]);
    });

    it("sends Worthy Of It All's first slide at its pickup less 2 beats when Holy Forever plays on into it, and nothing for Holy Forever's End inside that lead", async () => {
      // Holy Forever ends on 14, and Worthy Of It All's Verse 1 starts on 16, its pickup on 15, sent on
      // 13: the End falls inside the lead.
      const cuePoints: CuePoint[] = [
        { name: '1 - Count Off (Holy Forever)', time: 4 },
        { name: '1 - Intro', time: 8 },
        { name: '1 - End', time: 14 },
        { name: '2 - Verse 1 (Worthy Of It All)', time: 16 },
        { name: '2 - Chorus', time: 32 },
        { name: '2 - End', time: 48 },
      ];
      const slideTiming = await timingFile({ 'Worthy Of It All': [{ section: 'Verse 1', start: -0.25 }] });
      const { lead, play, sent, clockTo } = await timingRig(10, { cuePoints, slideTiming, leadBeats: 'default' });
      await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
      await play(2, 12);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      await clockTo(reported, BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
      await play(1.5, 13.5);
      await play(3, 16.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    // Holy Forever with its last section an Interlude, which has no group in Holy Forever and so
    // clears, with or without an End. Worthy Of It All's Verse 1 starts on 16.
    const interludeCuePoints = (interlude: number, end?: number): CuePoint[] => [
      { name: '1 - Count Off (Holy Forever)', time: 4 },
      { name: '1 - Intro', time: 8 },
      { name: '1 - Interlude', time: interlude },
      ...(end === undefined ? [] : [{ name: '1 - End', time: end }]),
      { name: '2 - Verse 1 (Worthy Of It All)', time: 16 },
      { name: '2 - Chorus', time: 32 },
      { name: '2 - End', time: 48 },
    ];
    // Verse 1's pickup a quarter bar before it, on 15, sent on 13 with the 2-beat lead.
    const VERSE_1_PICKUP = { 'Worthy Of It All': [{ section: 'Verse 1', start: -0.25 }] };

    it("sends Worthy Of It All's first slide at its pickup less 2 beats, and never the clear of Holy Forever's last section inside that lead, when Holy Forever has no End", async () => {
      // The Interlude clears on 14, after the pickup goes on 13. A song with no End always plays on.
      const slideTiming = await timingFile(VERSE_1_PICKUP);
      const { play, sent, clockTo } = await timingRig(10, { cuePoints: interludeCuePoints(14), slideTiming, leadBeats: 'default' });
      await play(2, 12);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      await clockTo(reported, BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
      await play(1, 13);
      await play(1.5, 14.5);
      await play(2, 16.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    it("sends Worthy Of It All's first slide at its pickup less 2 beats, and neither the clear of Holy Forever's last section nor its End inside that lead, when Holy Forever plays on into it", async () => {
      // The Interlude clears on 13.5 and the End is on 14, both after the pickup goes on 13.
      const slideTiming = await timingFile(VERSE_1_PICKUP);
      const { lead, play, sent, clockTo } = await timingRig(10, { cuePoints: interludeCuePoints(13.5, 14), slideTiming, leadBeats: 'default' });
      await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
      await play(2, 12);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      await clockTo(reported, BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
      await play(1.75, 13.75);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
      await play(0.5, 14.25);
      expect(await sent()).not.toContain(trigger(HOLY_FOREVER, 24));
      await play(2.25, 16.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    it("sends the clear of Holy Forever's last section on its downbeat, and Worthy Of It All's first slide after it, when the pickup comes due after that downbeat", async () => {
      // The Interlude clears on 12.5, before the pickup goes on 13.
      const slideTiming = await timingFile(VERSE_1_PICKUP);
      const { play, sent, clockTo } = await timingRig(10, { cuePoints: interludeCuePoints(12.5), slideTiming, leadBeats: 'default' });
      await play(2, 12);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      // On 13, with no report across the Interlude yet, the pickup does not go ahead of its clear.
      await clockTo(reported, BEAT_MS);
      expect((await sent()).slice(before)).toEqual([]);
      await play(0.75, 12.75);
      expect((await sent()).slice(before)).toEqual([CLEAR]);
      const downbeat = rig!.clock.now();
      await clockTo(downbeat, 0.25 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([CLEAR]);
      await clockTo(downbeat, 0.25 * BEAT_MS);

      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    it("sends nothing early for Worthy Of It All, and the clear of Holy Forever's last section on its downbeat, when Holy Forever stops at its End", async () => {
      // Holy Forever's End on 14 is 2 beats before Worthy Of It All, so its end toggle starts on Stop.
      const slideTiming = await timingFile(VERSE_1_PICKUP);
      const { producer, play, sent, clockTo } = await timingRig(10, { cuePoints: interludeCuePoints(13.5, 14), slideTiming, leadBeats: 'default' });
      expect((await producer.snapshot(loaded)).endToggles[1]).toBe('stop');
      await play(2, 12);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      await clockTo(reported, BEAT_MS);
      expect((await sent()).slice(before)).toEqual([]);
      await play(1.75, 13.75);

      expect((await sent()).slice(before)).toEqual([CLEAR]);
    });

    it("sends only Worthy Of It All's first slide, in place of the clear of Holy Forever's last section, when a Fade out dropped the slide before it went, and nothing on its downbeat", async () => {
      // The Interlude clears on 14, after the pickup's send point on 13 (setlist-controller#371).
      const slideTiming = await timingFile(VERSE_1_PICKUP);
      const { leader, producer, row, play, sent, clockTo } = await timingRig(10, { cuePoints: interludeCuePoints(14), slideTiming, leadBeats: 'default' });
      await play(2, 12);
      const reported = rig!.clock.now();
      const before = (await sent()).length;
      // The pickup waits for 13. The leader fades out, which drops it, and the producer arms
      // ProPresenter again before then.
      leader.send({ kind: 'fade-out' });
      await row((row) => row.arm === 'paused' && row.pause === 'fade-out');
      producer.send({ kind: 'arm', target: 'propresenter' });
      await row((row) => row.arm === 'armed');
      await clockTo(reported, 2 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([]);
      await play(2.25, 14.25);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
      await play(2.25, 16.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    it("sends the clear of Holy Forever's last section on its downbeat, and Worthy Of It All's first slide at once after it, when that slide is not on a pickup", async () => {
      // Verse 1's first slide is on 16, due on 14 with the lead, the Interlude's downbeat: a lead never
      // reaches back before a clear, but for a pickup.
      const slideTiming = await timingFile({});
      const { play, sent, clockTo } = await timingRig(10, { cuePoints: interludeCuePoints(14), slideTiming, leadBeats: 'default' });
      await play(2, 12);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      // On 14, the slide's go time, with no report across the Interlude yet, it waits for the clear.
      await clockTo(reported, 2 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([]);
      await play(2.25, 14.25);
      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 1)]);
      await play(2.25, 16.5);

      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    // The start of a song's first section counts its bars in that song's own meter, not in the
    // signature of the song before, which Live still reports while the playhead plays toward it.
    it("sends Worthy Of It All's first slide at its pickup counted in its own 4/4 when Ancient Gates in 6/8 plays on into it", async () => {
      // Ancient Gates ends on 12, and Worthy Of It All's Verse 1 starts on 16. Three quarters of a bar
      // of 4/4 is 3 beats, so its pickup is on 13, sent on 11; in 6/8 it would be 2.25 beats, on 13.75.
      const cuePoints: CuePoint[] = [
        { name: '1 - Intro (Ancient Gates)', time: 0 },
        { name: '1 - End', time: 12 },
        { name: '2 - Verse 1 (Worthy Of It All)', time: 16 },
        { name: '2 - Chorus', time: 32 },
        { name: '2 - End', time: 48 },
      ];
      const slideTiming = await timingFile({ 'Worthy Of It All': [{ section: 'Verse 1', start: -0.75 }] });
      const { lead, next, play, sent, clockTo } = await timingRig(20, { cuePoints, slideTiming, leadBeats: 'default', setup: { playing: false } });
      await lead({ kind: 'set-end-toggle', song: 1, toggle: 'continue' }, (snapshot) => snapshot.endToggles[1] === 'continue');
      // Live stopped in Worthy Of It All in 4/4, then clicked into Ancient Gates in 6/8, reads both.
      await walkStopped(next, { position: 4, numerator: 6, denominator: 8 });
      const started = next((snapshot) => snapshot.playing);
      rig!.live.setPlaying(true);
      await started;
      await play(4, 8);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      await clockTo(reported, 3 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, 3 * BEAT_MS);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    it("never sends the Chorus's first slide for its pickup while Worthy Of It All's Verse 1 before it is looped, and brings Verse 1's first slide back before the wrap", async () => {
      // Verse 1, from 0 to 16, changes on 4 and 12; the Chorus's pickup is 2.5 beats before 16, on
      // 13.5, sent on 11.5.
      const slideTiming = await timingFile({ 'Worthy Of It All': [{ section: 'Chorus', occurrence: 1, start: -0.625 }] });
      const { lead, play, sent, clockTo } = await timingRig(4, { cuePoints: WORTHY_OF_IT_ALL_CUE_POINTS, slideTiming, leadBeats: 'default' });
      await play(4, 8);
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 0);
      const before = (await sent()).length;
      await play(2, 10);
      const reported = rig!.clock.now();

      // Verse 1's change on 12 goes on 10, at once; the wrap's slide on 14.
      await clockTo(reported, 4 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 3)]);
      await clockTo(reported, 4 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 3), trigger(WORTHY_OF_IT_ALL, 1)]);
      await play(4, 14);
      await play(2.5, 0.5);

      expect(await sent()).not.toContain(trigger(WORTHY_OF_IT_ALL, 4));
    });

    // Worthy Of It All with an 8-bar Bridge (slides 18 to 21, the last on 88), a 1-bar Vamp on 96 with
    // no group, which clears, and the Chorus's second occurrence (slides 11 to 13) on 100.
    const VAMP_CUE_POINTS: CuePoint[] = [
      { name: '1 - Verse 1 (Worthy Of It All)', time: 0 },
      { name: '1 - Chorus', time: 32 },
      { name: '1 - Bridge', time: 64 },
      { name: '1 - Vamp', time: 96 },
      { name: '1 - Chorus', time: 100 },
      { name: '1 - End', time: 132 },
    ];
    const vampRig = async (start: number, leadBeats: number | 'default' = 'default', latenessLog?: { path: string }) => {
      const slideTiming = await timingFile({ 'Worthy Of It All': [{ section: 'Chorus', occurrence: 2, start }] });
      return timingRig(84, { cuePoints: VAMP_CUE_POINTS, slideTiming, leadBeats, latenessLog });
    };

    it("blanks the screen when the playhead is dragged back inside the Vamp after the Chorus's first slide went early, and sends that slide once more on its lead", async () => {
      const slideTiming = await timingFile({});
      const { next, play, sent, clockTo } = await timingRig(84, { cuePoints: VAMP_CUE_POINTS, slideTiming, leadBeats: 'default' });
      await play(12.25, 96.25);
      const reported = rig!.clock.now();
      const before = (await sent()).length;
      expect((await sent()).at(-1)).toBe(CLEAR);

      await clockTo(reported, 1.75 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
      await play(2, 98.25);

      const dragged = next((snapshot) => near(snapshot.position, 96.5));
      rig!.live.setPosition(96.5);
      await dragged;
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11), CLEAR]);
      await play(4, 100.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11), CLEAR, trigger(WORTHY_OF_IT_ALL, 11)]);
    });

    it("sends the Chorus's first slide 4.5 beats before it at 71 BPM, before the Vamp's downbeat, and never the Vamp's clear", async () => {
      const { next, sent, clockTo } = await vampRig(-0.625);
      const beatMs = 60_000 / 71;
      rig!.live.setTempo(71);
      let at = 84;
      const playTo = async (to: number) => {
        const seen = next((snapshot) => near(snapshot.position, to));
        rig!.live.advance((to - at) * beatMs);
        at = to;
        await seen;
      };
      await playTo(90);
      const reported = rig!.clock.now();
      const before = (await sent()).length;
      expect((await sent()).at(-1)).toBe(trigger(WORTHY_OF_IT_ALL, 21));

      // The Chorus on 100, its pickup on 97.5, sent on 95.5, 5.5 beats after the report at 90.
      await clockTo(reported, 5.5 * beatMs - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, 5.5 * beatMs);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
      await playTo(96.5);
      await playTo(98);
      await playTo(100.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
    });

    it("sends the Vamp's clear on its downbeat, and the Chorus's first slide after it, when the start comes due after that downbeat", async () => {
      const { play, sent, clockTo } = await vampRig(-0.25);
      await play(6, 90);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      // The pickup on 99 is sent on 97, after the Vamp's downbeat on 96.
      await clockTo(reported, 6 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([]);
      await play(6.25, 96.25);
      expect((await sent()).slice(before)).toEqual([CLEAR]);
      const downbeat = rig!.clock.now();
      await clockTo(downbeat, 0.75 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([CLEAR]);
      await clockTo(downbeat, 0.75 * BEAT_MS);

      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 11)]);
    });

    it("sends the Vamp's clear on its downbeat, and the Chorus's first slide on the report across its pickup, with a leadBeats of 0", async () => {
      const { play, sent } = await vampRig(-0.625, 0);
      await play(6, 90);
      const before = (await sent()).length;

      await play(6.25, 96.25);
      expect((await sent()).slice(before)).toEqual([CLEAR]);
      await play(1, 97.25);
      expect((await sent()).slice(before)).toEqual([CLEAR]);
      await play(0.5, 97.75);
      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 11)]);
      await play(2.75, 100.5);

      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 11)]);
    });

    it("never sends the wrap's slide before the Vamp's clear when a brace set by hand ends inside the Vamp, inside the lead after its downbeat, and never the Chorus's", async () => {
      const { next, play, sent, clockTo } = await vampRig(-0.625);
      await play(6, 90);
      // A brace from the Bridge's start, 64, to 97: the wrap's slide, the Bridge's first, would go on
      // 95, before the Vamp clears on 96.
      const on = next((snapshot) => snapshot.loop !== null);
      rig!.live.setLoop({ on: true, start: 64, length: 33 });
      await on;
      const reported = rig!.clock.now();
      const before = (await sent()).length;
      await clockTo(reported, 6 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([]);
      await play(6.25, 96.25);

      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 18)]);
      expect(await sent()).not.toContain(trigger(WORTHY_OF_IT_ALL, 11));
    });

    // The rig above, the Chorus's pickup on 97.5, sent on 95.5, once a Fade out dropped that slide
    // before it went and the producer armed ProPresenter again, with the clock on the Vamp's downbeat
    // and no report across it yet (setlist-controller#371).
    const fadedBeforeVamp = async (latenessLog?: { path: string }) => {
      const started = await vampRig(-0.625, 'default', latenessLog);
      await started.play(6, 90);
      const reported = rig!.clock.now();
      const before = (await started.sent()).length;
      started.leader.send({ kind: 'fade-out' });
      await started.row((row) => row.arm === 'paused' && row.pause === 'fade-out');
      started.producer.send({ kind: 'arm', target: 'propresenter' });
      await started.row((row) => row.arm === 'armed');
      await started.clockTo(reported, 6 * BEAT_MS);
      expect((await started.sent()).slice(before)).toEqual([]);
      return { ...started, before };
    };

    it("sends the Chorus's first slide at once in place of the Vamp's clear when a Fade out dropped it before it went, and not again on the Chorus's downbeat", async () => {
      const { play, sent, before } = await fadedBeforeVamp();
      await play(6.25, 96.25);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
      await play(4.25, 100.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
    });

    it("measures the Chorus's first slide, sent in place of the Vamp's clear after a Fade out dropped it, against its pickup less the lead, and logs no line for the Vamp", async () => {
      const path = join(await newFolder(), 'cue-lateness.log');
      const { play, sent, before } = await fadedBeforeVamp({ path });
      await play(6.25, 96.25);
      await play(4.25, 100.5);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);

      await rig!.close();
      setRig(undefined);
      // The report at 96.25 is 0.75 beat past the slide's send point, 95.5.
      const lines = (await latenessLines(path)).filter(({ section }) => section !== 'Bridge');
      expect(lines.map(({ song, section, slide, cause, lateMs }) => ({ song, section, slide, cause, lateMs }))).toEqual([
        { song: 1, section: 'Chorus', slide: 11, cause: 'played-into', lateMs: 375 },
      ]);
    });

    it("sends the Vamp's clear, never the Chorus's first slide, at 150 BPM when a jump tapped late at the Vamp's downbeat still waits, and the jump's own slide on its landing", async () => {
      const { leader, next, sent } = await vampRig(-0.625);
      const beatMs = 60_000 / 150;
      rig!.live.setTempo(150);
      let at = 84;
      const playTo = async (to: number) => {
        const seen = next((snapshot) => near(snapshot.position, to));
        rig!.live.advance((to - at) * beatMs);
        at = to;
        await seen;
      };
      await playTo(90);
      // The Chorus's pickup on 97.5 goes on 95.5, after this report on the server's clock.
      await playTo(95.45);
      const before = (await sent()).length;

      // The tap at 95.45 is inside the late window of the bar line on 96, 0.625 beat at 150 BPM, so
      // the jump to Verse 1 waits past the Vamp's downbeat, and the tap drops the pickup before it
      // goes. Live reports the Vamp only after it has the tap.
      rig!.live.holdReplies();
      rig!.live.advance(0.75 * beatMs);
      leader.send({ kind: 'jump', song: 1, section: 0 });
      await vi.waitFor(() => expect(rig!.received('/live/song/cue_point/jump')).toHaveLength(1), { interval: 5 });
      const vamp = next((snapshot) => near(snapshot.position, 96.2) && snapshot.jump?.section === 0);
      rig!.live.releaseReplies();
      await vamp;
      expect((await sent()).slice(before)).toEqual([CLEAR]);
      const landed = next((snapshot) => snapshot.jump === null && snapshot.position !== null && snapshot.position < 4);
      rig!.live.advance(4 * beatMs);
      await landed;

      expect((await sent()).slice(before)).toEqual([CLEAR, trigger(WORTHY_OF_IT_ALL, 1)]);
    });

    it("sends the Chorus's first slide again in place of the Vamp's clear when the producer disarmed ProPresenter after the slide went early and armed it again", async () => {
      const { producer, row, play, sent, clockTo } = await vampRig(-0.625);
      await play(6, 90);
      const reported = rig!.clock.now();
      const before = (await sent()).length;
      await clockTo(reported, 5.5 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
      // Disarming forgets the slide sent early.
      producer.send({ kind: 'disarm', target: 'propresenter' });
      await row((row) => row.arm === 'disarmed');
      producer.send({ kind: 'arm', target: 'propresenter' });
      await row((row) => row.arm === 'armed');
      await play(6.25, 96.25);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11), trigger(WORTHY_OF_IT_ALL, 11)]);
      await play(4.25, 100.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11), trigger(WORTHY_OF_IT_ALL, 11)]);
    });

    it("sends the Chorus's first slide once more on its downbeat when the row's Clear slide button cleared it after it went early", async () => {
      const { producer, play, sent, clockTo } = await vampRig(-0.625);
      await play(6, 90);
      const reported = rig!.clock.now();
      const before = (await sent()).length;
      // The Chorus on 100, its pickup on 97.5, sent on 95.5, before the Vamp's clear on 96.
      await clockTo(reported, 5.5 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
      await play(6.25, 96.25);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11)]);
      // The operator clears the screen from the row, inside the Vamp.
      await press(producer, 'clear');
      await play(4.25, 100.5);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 11), CLEAR, trigger(WORTHY_OF_IT_ALL, 11)]);
    });

    it("brings Holy Forever's Chorus 1's first slide back at its pickup less 2 beats before each wrap of its loop", async () => {
      const slideTiming = await timingFile(HOLY_FOREVER_PICKUPS);
      const { lead, play, sent, clockTo } = await timingRig(56, { cuePoints: HOLY_FOREVER_CHORUSES, slideTiming, leadBeats: 'default' });
      await play(4, 60);
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 2);
      await play(12, 72);
      let reported = rig!.clock.now();
      let before = (await sent()).length;

      // The brace ends on 80; the pickup 2 beats before it is 78, sent on 76.
      await clockTo(reported, 4 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, 4 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 9)]);
      await play(7, 79);
      await play(1.5, 48.5);
      expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 9)]);

      // A second time round: Chorus 1's second slide on 64, then the pickup again.
      await play(23.5, 72);
      reported = rig!.clock.now();
      before = (await sent()).length;
      await clockTo(reported, 4 * BEAT_MS);
      await play(8.5, 48.5);

      expect((await sent()).slice(before)).toEqual([trigger(HOLY_FOREVER, 9)]);
    });

    // Worthy Of It All with three 8-bar Choruses, the third (slides 14 to 17) on 96 changing on bars
    // 3.5, 5.5 and 7.5, beats 110, 118 and 126, and starting 2.5 beats early.
    const THIRD_CHORUS_CUE_POINTS: CuePoint[] = [
      { name: '1 - Verse 1 (Worthy Of It All)', time: 0 },
      { name: '1 - Chorus', time: 32 },
      { name: '1 - Chorus', time: 64 },
      { name: '1 - Chorus', time: 96 },
      { name: '1 - End', time: 128 },
    ];
    const THIRD_CHORUS = { 'Worthy Of It All': [{ section: 'Chorus', occurrence: 3, changes: [3.5, 5.5, 7.5], start: -0.625 }] };

    it("brings the third Chorus's first slide back 2 beats before the wrap of its loop, never before its last slide, when its start passes that slide", async () => {
      const slideTiming = await timingFile(THIRD_CHORUS);
      const { lead, play, sent, clockTo } = await timingRig(108, { cuePoints: THIRD_CHORUS_CUE_POINTS, slideTiming, leadBeats: 'default' });
      await play(4, 112);
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
      await play(8, 120);
      const reported = rig!.clock.now();
      const before = (await sent()).length;

      // The last slide on 126 goes on 124 (bar 7.0); the wrap's on 126, the brace's end less 2 beats,
      // not on 123.5 (bar 6.875).
      await clockTo(reported, 4 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([]);
      await clockTo(reported, 4 * BEAT_MS);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 17)]);
      await clockTo(reported, 6 * BEAT_MS - 1);
      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 17)]);
      await clockTo(reported, 6 * BEAT_MS);

      expect((await sent()).slice(before)).toEqual([trigger(WORTHY_OF_IT_ALL, 17), trigger(WORTHY_OF_IT_ALL, 14)]);
    });

    it('notes a start that passes its section\'s own last change, which a loop wrap sends with the normal lead, and it is no problem', async () => {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      const slideTiming = await timingFile(THIRD_CHORUS);

      const { shown } = await pickedRig(NOVEMBER_8.id, THIRD_CHORUS_CUE_POINTS, slideTiming);

      expect(shown.check.kind).toBe('matched');
      expect(shown.check.kind === 'matched' && shown.check.notes).toContain('Worthy Of It All: slide timing Chorus 3, start -0.625 passes its last change, a loop wrap sends slide 1 the normal lead early');
    });

    it("never sends Verse 3's first slide for its pickup when the leader's Stop goes before it is due", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { leader, next, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const reported = rig!.clock.now();
      rig!.live.holdReplies();
      leader.send({ kind: 'stop' });
      await vi.waitFor(() => expect(rig!.received('/live/song/stop_playing')).toHaveLength(1), { interval: 5 });
      await clockTo(reported, 4 * BEAT_MS + 100);
      expect(await triggers()).toEqual([]);
      const stopped = next((snapshot) => !snapshot.playing);
      rig!.live.releaseReplies();
      await stopped;

      expect(await triggers()).toEqual([]);
    });

    it("never sends Verse 3's first slide for its pickup once a jump is tapped before it is due", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { lead, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4.5, 104.5);
      const reported = rig!.clock.now();
      await lead({ kind: 'jump', song: 1, section: 1 }, (snapshot) => snapshot.jump?.section === 1);
      await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
      await clockTo(reported, 3.5 * BEAT_MS + 100);

      expect(await triggers()).toEqual([]);
    });

    it("never sends Verse 3's first slide for its pickup once the leader fades out before it is due", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { leader, producer, row, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const reported = rig!.clock.now();
      leader.send({ kind: 'fade-out' });
      await row((row) => row.arm === 'paused' && row.pause === 'fade-out');
      producer.send({ kind: 'arm', target: 'propresenter' });
      await row((row) => row.arm === 'armed');
      await clockTo(reported, 4 * BEAT_MS + 100);

      expect(await triggers()).toEqual([]);
    });

    it("never sends Verse 3's first slide for its pickup once the leader loops Chorus 1 before it is due, and brings Chorus 1's first slide back before the wrap", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { lead, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      const reported = rig!.clock.now();
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
      // The wrap on 112 goes on 110.
      await clockTo(reported, 6 * BEAT_MS);
      await play(8.5, 80.5);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5)]);
    });

    // Ancient Gates on SLIDES_CUE_POINTS with Chorus 1, 80 to 112, starting half a bar early: a brace
    // on Chorus 1 wraps to its first slide for its pickup on 110, sent on 108.
    it("sends Chorus 1's first slide at once when the leader presses Loop after its own pickup beat and before its end, and not again on the wrap", async () => {
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Chorus 1', start: -0.5 }] });
      const { lead, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      // Verse 3's first slide, on 112, goes on 110.
      await clockTo(rig!.clock.now(), 6 * BEAT_MS + 100);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7)]);
      await play(7.8, 111.8);
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
      // Past the wrap's pickup on 110 and before the brace's end on 112: the wrap's slide goes at once.
      await vi.waitFor(async () => expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5)]), { interval: 5 });
      await play(0.7, 80.5);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 7), trigger(ANCIENT_GATES, 5)]);
    });

    it("sends Verse 3's first slide at once when the leader turns the loop off after its pickup beat and before its downbeat, and not again on the downbeat", async () => {
      const slideTiming = await timingFile(VERSE_3_PICKUP);
      const { lead, play, triggers, clockTo } = await timingRig(100, { slideTiming, leadBeats: 'default' });
      await play(4, 104);
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop?.section?.section === 3);
      // The wrap on 112 goes on 110, in place of Verse 3's first slide for its pickup.
      await clockTo(rig!.clock.now(), 6 * BEAT_MS + 100);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5)]);
      await play(7, 111);
      // Past Verse 3's pickup on 110 and before its downbeat on 112: its first slide goes at once.
      await lead({ kind: 'loop' }, (snapshot) => snapshot.loop === null);
      await vi.waitFor(async () => expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 7)]), { interval: 5 });
      await play(1.5, 112.5);

      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 5), trigger(ANCIENT_GATES, 7)]);
    });

    describe('after a song with no End', () => {
      const notesOf = (check: PreServiceCheck) => ('notes' in check ? check.notes : []);
      const timingProblems = (check: PreServiceCheck) => (check.kind === 'unmatched' ? check.problems.filter((line) => line.includes('slide timing')) : []);
      const holyForeverSent = async (sent: () => Promise<string[]>) => (await sent()).filter((path) => path.includes(HOLY_FOREVER));
      // The row's check on the November 8 playlist once ProPresenter has read it and every song's meter
      // is read. Until the read lands, the check is the playlist's "could not be read" problem alone,
      // with no note and no slide timing line.
      const unread = (check: PreServiceCheck) => check.kind === 'unmatched' && check.problems.some((line) => line.endsWith('could not be read from ProPresenter'));
      const everyMeterRead = (row: Connection) =>
        row.pick?.picked?.id === NOVEMBER_8.id &&
        row.check.kind !== 'not-checked' &&
        !beforePick(row) &&
        !unread(row.check) &&
        !notesOf(row.check).some((line) => line.endsWith('meter not read yet'));
      // Ancient Gates on SLIDES_CUE_POINTS with no End, then Holy Forever's Verse 1 on 144: Ancient
      // Gates' Verse 3 runs from 112 to 144, its 3 slides over 8 bars of 4/4, changing on 124 and 132.
      const AFTER_NO_END: CuePoint[] = [...SLIDES_CUE_POINTS.slice(0, 5), { name: '2 - Verse 1 (Holy Forever)', time: 144 }, { name: '2 - End', time: 176 }];
      // The same with Ancient Gates' End on 144, so Holy Forever's Verse 1 starts on it.
      const AFTER_END: CuePoint[] = [...SLIDES_CUE_POINTS, { name: '2 - Verse 1 (Holy Forever)', time: 144 }, { name: '2 - End', time: 176 }];
      // Ancient Gates in 4/4 with no End, its Verse 3 from 32 to 56 changing on 40 and 48, then Holy
      // Forever in 6/8 from 56. Split in 6/8, the same 24 beats would change on 41 and 47.
      const INTO_SIX_EIGHT: CuePoint[] = [
        { name: '1 - Verse 1 (Ancient Gates)', time: 0 },
        { name: '1 - Verse 3', time: 32 },
        { name: '2 - Verse 1 (Holy Forever)', time: 56 },
        { name: '2 - End', time: 80 },
      ];

      // The slide timing problems once Live, stopped on `from` in 4/4, is clicked into `to`, also in
      // 4/4, so both songs' meters are read.
      async function problemsAfterWalk(cuePoints: CuePoint[], slideTiming: string, from: number, to: number) {
        setPro(await startFakeProPresenter());
        pro!.listNovember8();
        const { next, row } = await pickedRig(NOVEMBER_8.id, cuePoints, slideTiming, { playing: false, position: from });
        await walkStopped(next, { position: to, numerator: 4, denominator: 4 });
        return timingProblems((await row(everyMeterRead)).check);
      }

      it("names a start that lands between the last section's start and its last change as a problem, passing the last change of Ancient Gates", async () => {
        // A start of -4 bars lands on 128, after Verse 3's start on 112 and before its change on 132.
        const slideTiming = await timingFile({ 'Holy Forever': [{ section: 'Verse 1', start: -4 }] });

        expect(await problemsAfterWalk(AFTER_NO_END, slideTiming, 120, 150)).toEqual(['Holy Forever: slide timing Verse 1 1, start -4 passes the last change of Ancient Gates']);
      });

      it("bounds the start by the last change Ancient Gates' own changes give its last section, not the even split's", async () => {
        // Verse 3's changes on bars 2 and 6 put its last change on 136, past the even split's 132. A start
        // of -2.5 bars lands on 134, between the two.
        const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', changes: [2, 6] }], 'Holy Forever': [{ section: 'Verse 1', start: -2.5 }] });

        expect(await problemsAfterWalk(AFTER_NO_END, slideTiming, 120, 150)).toEqual(['Holy Forever: slide timing Verse 1 1, start -2.5 passes the last change of Ancient Gates']);
      });

      it("bounds the start by the last change of the group Ancient Gates' own entry gives its last section, not its Verse 3's", async () => {
        // Group 18, a Bridge of 24 slides, splits Verse 3's 32 beats on beats, its last change on 143,
        // past Verse 3's own 132. A start of -0.5 bars lands on 142, between the two.
        const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', group: 18 }], 'Holy Forever': [{ section: 'Verse 1', start: -0.5 }] });

        expect(await problemsAfterWalk(AFTER_NO_END, slideTiming, 120, 150)).toEqual(['Holy Forever: slide timing Verse 1 1, start -0.5 passes the last change of Ancient Gates']);
      });

      it("sends Holy Forever's first slide 2 beats before its downbeat, not at that start's pickup, when the start passes Ancient Gates' last change", async () => {
        const slideTiming = await timingFile({ 'Holy Forever': [{ section: 'Verse 1', start: -4 }] });
        const { play, sent, clockTo } = await timingRig(120, { cuePoints: AFTER_NO_END, slideTiming, leadBeats: 'default' });
        // Across the pickup on 128, less the lead on 126, and Verse 3's change on 132: nothing of Holy
        // Forever.
        await play(4, 124);
        await play(14, 138);
        const reported = rig!.clock.now();
        // Verse 1 starts on 144; 2 beats before it is 142, 4 beats after the report at 138.
        await clockTo(reported, 4 * BEAT_MS - 1);
        expect(await holyForeverSent(sent)).toEqual([]);
        await clockTo(reported, 4 * BEAT_MS);

        expect(await holyForeverSent(sent)).toEqual([trigger(HOLY_FOREVER, 1)]);
      });

      it("takes a start that lands after Ancient Gates' last change, and sends Holy Forever's first slide at its pickup less 2 beats", async () => {
        // A start of -2 bars lands on 136, after the change on 132, and goes on 134.
        const slideTiming = await timingFile({ 'Holy Forever': [{ section: 'Verse 1', start: -2 }] });
        expect(await problemsAfterWalk(AFTER_NO_END, slideTiming, 120, 150)).toEqual([]);
        await rig!.close();
        setRig(undefined);
        await pro!.close();
        setPro(undefined);

        const { play, sent, clockTo } = await timingRig(120, { cuePoints: AFTER_NO_END, slideTiming, leadBeats: 'default' });
        await play(4, 124);
        await play(8, 132);
        const reported = rig!.clock.now();
        await clockTo(reported, 2 * BEAT_MS - 1);
        expect(await holyForeverSent(sent)).toEqual([]);
        await clockTo(reported, 2 * BEAT_MS);

        expect(await holyForeverSent(sent)).toEqual([trigger(HOLY_FOREVER, 1)]);
      });

      it('names a start that lands before the End of a song with one as a problem, passing the end of Ancient Gates', async () => {
        // A start of -1 bar lands on 140, before Ancient Gates' End on 144.
        const slideTiming = await timingFile({ 'Holy Forever': [{ section: 'Verse 1', start: -1 }] });

        expect(await problemsAfterWalk(AFTER_END, slideTiming, 120, 150)).toEqual(['Holy Forever: slide timing Verse 1 1, start -1 passes the end of Ancient Gates']);
      });

      it("judges Ancient Gates' last change in its own 4/4, not in Holy Forever's 6/8, in the check and in the slides sent", async () => {
        // A start of -2.9 bars of 6/8 lands on 47.3: before Ancient Gates' change on 48 in 4/4, but after
        // the 47 it would be in 6/8.
        const slideTiming = await timingFile({ 'Holy Forever': [{ section: 'Verse 1', start: -2.9 }] });
        const { next, row, play, sent, clockTo } = await timingRig(60, { cuePoints: INTO_SIX_EIGHT, slideTiming, leadBeats: 'default', setup: { playing: false, signature: { numerator: 6, denominator: 8 } } });
        // Live stopped in Holy Forever in 6/8, then clicked into Ancient Gates in 4/4, reads both.
        await walkStopped(next, { position: 8, numerator: 4, denominator: 4 });

        expect(timingProblems((await row(everyMeterRead)).check)).toEqual(['Holy Forever: slide timing Verse 1 1, start -2.9 passes the last change of Ancient Gates']);

        const started = next((snapshot) => snapshot.playing);
        rig!.live.setPlaying(true);
        await started;
        await play(36, 44);
        const reported = rig!.clock.now();
        // Verse 1 starts on 56; 2 beats before it is 54, 10 beats after the report at 44. The pickup on
        // 47.3 would go on 45.3.
        await clockTo(reported, 10 * BEAT_MS - 1);
        expect(await holyForeverSent(sent)).toEqual([]);
        await clockTo(reported, 10 * BEAT_MS);

        expect(await holyForeverSent(sent)).toEqual([trigger(HOLY_FOREVER, 1)]);
      });
    });
  });

  // The slides follow the order that plays: a skipped section's never show, and a planned jump's target shows its own.
  describe('a skip and a planned jump', () => {
    // SLIDES_CUE_POINTS with Chorus 1 skipped, so Verse 2 (48 to 80) goes on to Verse 3, which plays from 80.
    const SKIP_CHORUS_1: CuePoint[] = SLIDES_CUE_POINTS.map((cue) => (cue.name === '1 - Chorus 1' ? { ...cue, name: '1 - Chorus 1 +SKIP' } : cue));
    // SLIDES_CUE_POINTS with a jump from Verse 3 (112 to 144) back to Chorus 1.
    const BACK_TO_CHORUS_1: CuePoint[] = SLIDES_CUE_POINTS.map((cue) => (cue.name === '1 - Verse 3' ? { ...cue, name: '1 - Verse 3 >>> Chorus 1' } : cue));

    it("sends the slide 1 of the section that plays next early for its pickup, from the beat it plays from, and never the skipped section's", async () => {
      const slideTiming = await timingFile({ 'Ancient Gates': [{ section: 'Verse 3', start: -1 }] });
      const { play, triggers, clockTo } = await timingRig(68, { cuePoints: SKIP_CHORUS_1, slideTiming, leadBeats: 'default' });
      await play(4, 72);
      const reported = rig!.clock.now();
      const before = (await triggers()).length;

      // Verse 3 plays from Verse 2's end, 80; a bar before it is 76, and 2 beats before that 74, 2 beats after the report.
      await clockTo(reported, 2 * BEAT_MS - 1);
      expect((await triggers()).slice(before)).toEqual([]);
      await clockTo(reported, 2 * BEAT_MS);
      expect((await triggers()).slice(before)).toEqual([trigger(ANCIENT_GATES, 7)]);

      // The jump goes in Verse 2's last bar, and Live lands it on Verse 3 on the bar line at 80.
      await play(4, 76);
      await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
      await play(4.5, 112.5);

      expect(await triggers()).not.toContain(trigger(ANCIENT_GATES, 5));
      expect((await triggers()).slice(before).filter((path) => path !== trigger(ANCIENT_GATES, 7))).toEqual([]);
    });

    it("sends the slide of the section that plays next early after a planned jump to a skipped section, never that section's", async () => {
      // Verse 2 (48 to 80) jumps to a skipped Verse 1, so it plays on into Chorus 1.
      const cuePoints = SLIDES_CUE_POINTS.map((cue) => (cue.name === '1 - Verse 1' ? { ...cue, name: '1 - Verse 1 +SKIP' } : cue.name === '1 - Verse 2' ? { ...cue, name: '1 - Verse 2 >>> Verse 1' } : cue));
      const { play, triggers, clockTo } = await timingRig(72, { cuePoints, leadBeats: 'default' });
      await play(4, 76);
      const reported = rig!.clock.now();
      const before = (await triggers()).length;

      await clockTo(reported, 3 * BEAT_MS);
      expect((await triggers()).slice(before)).toEqual([trigger(ANCIENT_GATES, 5)]);
      await play(4.5, 80.5);
      expect((await triggers()).slice(before)).toEqual([trigger(ANCIENT_GATES, 5)]);
      expect(rig!.received(JUMP)).toEqual([]);
    });

    it("shows the planned jump's target's slides once it lands", async () => {
      const { play, triggers } = await timingRig(132, { cuePoints: BACK_TO_CHORUS_1 });
      await play(8, 140);
      await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
      const before = (await triggers()).length;

      // Live lands the jump on Chorus 1's start on the bar line at 144.
      await play(4.5, 80.5);

      expect((await triggers()).slice(before)).toEqual([trigger(ANCIENT_GATES, 5)]);
    });
  });
});

// Holy Forever from listNovember8(), with an 8-bar Outro, which has no group of its name, after its
// Verse 1, and an End that clears after the Outro cleared, unless a slide timing entry gives the Outro
// a group, when the End shows its Ending group.
const HOLY_FOREVER_OUTRO: CuePoint[] = [
  { name: '1 - Intro (Holy Forever)', time: 0 },
  { name: '1 - Verse 1', time: 16 },
  { name: '1 - Outro', time: 48 },
  { name: '1 - End', time: 80 },
];

// Ancient Gates with an 8-bar Verse 3 and no group for its End, then HOLY_FOREVER_OUTRO's sections.
const TIMING_CHECKED: CuePoint[] = [
  { name: '1 - Verse 1 (Ancient Gates)', time: 0 },
  { name: '1 - Verse 3', time: 32 },
  { name: '1 - End', time: 64 },
  { name: '2 - Verse 1 (Holy Forever)', time: 64 },
  { name: '2 - Outro', time: 96 },
  { name: '2 - End', time: 128 },
];

// A path as a pattern that matches it alone.
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
