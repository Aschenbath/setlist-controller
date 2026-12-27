import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import { picksStore } from '../src/server/propresenter-picks.ts';
import type { Connection, PreServiceCheck } from '../src/shared/snapshot.ts';
import { CheckResult } from '../web/src/PreServiceCheck.tsx';
import { startFakeProPresenter } from './fake-propresenter.ts';
import { loaded, type LiveSetup } from './harness.ts';
import { ANCIENT_GATES, armedRig, beforePick, CHECKED_SET, closeAfterEach, fileCheck, HOLY_FOREVER, HOUSE_OF_THE_LORD, LOOP, matched, newFolder, NOVEMBER_8, NOVEMBER_8_CUE_POINTS, OCTOBER_11, OCTOBER_25, pickedRig, POLL_MS, pro, proRig, proRow, rig, sameCheck, setPro, setRig, SLIDES_CUE_POINTS, steadyHeartbeat, THERE_IS_FREEDOM, trigger, UNNAMED_11, UNNAMED_12, walkStopped } from './propresenter-harness.ts';

// The ProPresenter target (test/propresenter-harness.ts): the pre-service check.

closeAfterEach();

// A check with lines it cannot match and no problem or note; one with problems (under "Problems:"),
// lines it cannot match (under "Cannot match:") and notes (under "Notes:"); and a matched check with
// its notes, each with its keys in the order the row keeps them.
const unmatched = (...names: string[]): PreServiceCheck => ({ kind: 'unmatched', names, problems: [], notes: [] });
const NO_PLAYLIST_PICKED = fileCheck({ problems: ['no playlist picked'] });
// The check of CHECKED_SET against each recorded playlist, as recorded.
const OCTOBER_25_LINES = fileCheck({
  names: ['House of the Lord: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
  notes: ['There Is Freedom: no group Count Off, shows slide 1', 'There Is Freedom: no group Outro, clears', 'There Is Freedom: no group End, clears'],
});
const OCTOBER_11_LINES = fileCheck({
  names: ['There Is Freedom: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
  problems: ['House of the Lord: not authorized in ProPresenter'],
});

describe('the pre-service check', () => {
  it('says no playlist picked, as a problem and not a line it cannot match, until the producer picks one, on the producer row and the setup screen', async () => {
    const { row } = await proRig({ cuePoints: CHECKED_SET });

    const shown = await row((row) => row.connection === 'online' && row.check.kind !== 'not-checked');

    expect(shown.check).toEqual(NO_PLAYLIST_PICKED);
    const status = await rig!.connectionsStatus(({ connections }) => connections.some((row) => row.name === 'propresenter' && row.check.kind !== 'not-checked'));
    expect(status.connections.find((row) => row.name === 'propresenter')?.check).toEqual(NO_PLAYLIST_PICKED);
  });

  it('notes each section with no group of its name, Count Off included, and names each song with no presentation, a placeholder included, on the producer row and the setup screen', async () => {
    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(OCTOBER_25_LINES);
    const status = await rig!.connectionsStatus(({ connections }) => connections.some((row) => row.name === 'propresenter' && sameCheck(OCTOBER_25_LINES)(row)));
    expect(status.connections.find((row) => row.name === 'propresenter')?.check).toEqual(OCTOBER_25_LINES);
  });

  it("names the quiet status stream first among the problems while it is quiet, ahead of the playlist's own, until its heartbeat is steady", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, row } = await pickedRig(OCTOBER_11.id);
    await row(sameCheck(OCTOBER_11_LINES));
    await pro!.streaming();
    pro!.loseHeartbeat();
    const quiet = fileCheck({
      names: ['There Is Freedom: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
      problems: ["ProPresenter's status stream is quiet: quit and reopen ProPresenter before the service.", 'House of the Lord: not authorized in ProPresenter'],
    });

    clock.advance(10_000);
    expect((await row(sameCheck(quiet))).check).toEqual(quiet);

    await pro!.streaming();
    await steadyHeartbeat(clock);
    expect((await row(sameCheck(OCTOBER_11_LINES))).check).toEqual(OCTOBER_11_LINES);
  });

  it('notes a section the song repeats once, under the name its first occurrence carries, and the check reads as matched', async () => {
    const repeats: CuePoint[] = [
      { name: '1 - Count Off (There Is Freedom)', time: 0 },
      { name: '1 - Chorus', time: 8 },
      { name: '1 - Outro', time: 24 },
      { name: '1 - Verse 1', time: 32 },
      { name: '1 - outro', time: 48 },
      { name: '1 - End', time: 56 },
    ];

    const { shown } = await pickedRig(OCTOBER_25.id, repeats);

    expect(shown.check).toEqual(matched('There Is Freedom: no group Count Off, shows slide 1', 'There Is Freedom: no group Outro, clears', 'There Is Freedom: no group End, clears'));
  });

  it("notes a section the song repeats once for each thing it does, when it comes both before and after the song's first section with a group", async () => {
    const repeats: CuePoint[] = [
      { name: '1 - Count Off (There Is Freedom)', time: 0 },
      { name: '1 - Outro', time: 8 },
      { name: '1 - Chorus', time: 16 },
      { name: '1 - Outro', time: 32 },
      { name: '1 - End', time: 40 },
    ];

    const { shown } = await pickedRig(OCTOBER_25.id, repeats);

    expect(shown.check).toEqual(
      matched('There Is Freedom: no group Count Off, shows slide 1', 'There Is Freedom: no group Outro, shows slide 1', 'There Is Freedom: no group Outro, clears', 'There Is Freedom: no group End, clears'),
    );
  });

  it("says what each section with no group of its name does: shows slide 1 before the song's first section with a group, and clears after it, as an End with neither an End nor an Ending group does", async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();

    const { shown } = await pickedRig(NOVEMBER_8.id, NOVEMBER_8_CUE_POINTS);

    expect(shown.check).toEqual(
      matched(
        'Ancient Gates: no group Count Off, shows slide 1',
        'Ancient Gates: no group Intro, shows slide 1',
        'Ancient Gates: no group Turnaround, clears',
        'Ancient Gates: no group Interlude, clears',
        'Ancient Gates: no group End, clears',
        'Holy Forever: no group Count Off, shows slide 1',
        // Live sits in Ancient Gates, so Holy Forever's bars are not judged: a note after the song's
        // group lines, where its "changed on beats" notes would go.
        'Holy Forever: meter not read yet',
        // Its two groups with no name hold words no section reaches, a note each, last. Ancient Gates'
        // group with no name holds none.
        'Holy Forever: unnamed group 11 (1 slide), no section shows it',
        'Holy Forever: unnamed group 12 (2 slides), no section shows it',
      ),
    );
  });

  it('notes a name whose count of sections differs from its count of groups once, as a note and not a problem, as Holy Forever repeats its one Chorus 1 group', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const holyForever: CuePoint[] = [
      { name: '1 - Count Off (Holy Forever)', time: 0 },
      { name: '1 - Verse 1', time: 8 },
      { name: '1 - Pre Chorus 1', time: 24 },
      { name: '1 - Chorus 1', time: 32 },
      { name: '1 - Chorus 1', time: 48 },
      { name: '1 - Chorus 1', time: 64 },
      { name: '1 - End', time: 80 },
    ];

    const { shown } = await pickedRig(NOVEMBER_8.id, holyForever);

    expect(shown.check).toEqual(
      matched(
        'Holy Forever: no group Count Off, shows slide 1',
        'Holy Forever: 3 sections Chorus 1, 1 group',
        'Holy Forever: unnamed group 11 (1 slide), no section shows it',
        'Holy Forever: unnamed group 12 (2 slides), no section shows it',
      ),
    );
  });

  it('notes fewer sections of a name than groups, none for equal counts, and still notes a missing End last, as Worthy Of It All has five Chorus groups', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    // 8-bar Choruses, so the first Chorus group's 4 slides go on bars.
    const worthy: CuePoint[] = [
      { name: '1 - Verse 1 (Worthy Of It All)', time: 0 },
      { name: '1 - Chorus', time: 16 },
      { name: '1 - Verse 1', time: 48 },
      { name: '1 - Chorus', time: 64 },
      { name: '1 - End', time: 96 },
    ];

    const { shown } = await pickedRig(NOVEMBER_8.id, worthy);

    expect(shown.check).toEqual(matched('Worthy Of It All: 2 sections Chorus, 5 groups', 'Worthy Of It All: no group End, clears'));
  });

  it('notes an End whose presentation has neither an End nor an Ending group', async () => {
    setPro(await startFakeProPresenter());
    pro!.renameGroup(THERE_IS_FREEDOM, 'Ending', 'Coda');

    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(
      fileCheck({
        names: ['House of the Lord: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
        notes: ['There Is Freedom: no group Count Off, shows slide 1', 'There Is Freedom: no group Outro, clears', 'There Is Freedom: no group End, clears'],
      }),
    );
  });

  it('says a presentation this Mac is not authorized for is not authorized, as a problem and with no group lines for its song, on the producer row and the setup screen', async () => {
    const { shown } = await pickedRig(OCTOBER_11.id);

    expect(shown.check).toEqual(OCTOBER_11_LINES);
    const status = await rig!.connectionsStatus(({ connections }) => connections.some((row) => row.name === 'propresenter' && sameCheck(OCTOBER_11_LINES)(row)));
    expect(status.connections.find((row) => row.name === 'propresenter')?.check).toEqual(OCTOBER_11_LINES);
  });

  it("matches a song on the presentation's own name, so the item House of the Lord - [ Full ] matches, and says its arrangement is not Master once it is authorized, as a problem and with no group lines for its song", async () => {
    setPro(await startFakeProPresenter());
    pro!.authorize(HOUSE_OF_THE_LORD);
    // A section House of the Lord's presentation has no group of, which would name a line on Master.
    const offMaster = CHECKED_SET.map((point) => (point.name === '2 - Chorus (House of the Lord)' ? { ...point, name: '2 - Coda (House of the Lord)' } : point));

    const { shown } = await pickedRig(OCTOBER_11.id, offMaster);

    expect(shown.check).toEqual(
      fileCheck({
        names: ['There Is Freedom: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
        problems: ['House of the Lord: arrangement Full in ProPresenter, not Master'],
      }),
    );
  });

  it('says a song whose playlist item has no presentation linked has no presentation', async () => {
    setPro(await startFakeProPresenter());
    pro!.beforeSongsResolved();
    pro!.authorize(HOUSE_OF_THE_LORD);

    const { shown } = await pickedRig(OCTOBER_11.id);

    expect(shown.check).toEqual(unmatched('There Is Freedom: no presentation or playlist item of its name', 'House of the Lord: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'));
  });

  it('matches when every song has its presentation and every section its group', async () => {
    const matching: CuePoint[] = [
      { name: '1 - Verse 1 (There Is Freedom)', time: 0 },
      { name: '1 - Pre Chorus', time: 16 },
      { name: '1 - chorus', time: 32 },
    ];

    const { shown } = await pickedRig(OCTOBER_25.id, matching);

    expect(shown.check).toEqual(matched());
  });

  it("matches a song by its playlist item's name when its presentation's own name differs, and checks its groups as any song's (setlist-controller#579)", async () => {
    setPro(await startFakeProPresenter());
    pro!.renamePresentation(THERE_IS_FREEDOM, 'There Is Freedom (Live)');

    const { shown } = await pickedRig(OCTOBER_25.id, [
      { name: '1 - Verse 1 (There Is Freedom)', time: 0 },
      { name: '1 - Pre Chorus', time: 16 },
      { name: '1 - Outro', time: 32 },
    ]);

    expect(shown.check).toEqual(matched('There Is Freedom: no group Outro, clears'));
  });

  it('says a song matches neither a presentation nor a playlist item of its name (setlist-controller#579)', async () => {
    setPro(await startFakeProPresenter());
    pro!.renamePresentation(THERE_IS_FREEDOM, 'There Is Freedom (Live)');
    pro!.renameItem(OCTOBER_25.id, THERE_IS_FREEDOM, 'Freedom');

    const { shown } = await pickedRig(OCTOBER_25.id, [{ name: '1 - Verse 1 (There Is Freedom)', time: 0 }]);

    expect(shown.check).toEqual(unmatched('There Is Freedom: no presentation or playlist item of its name'));
  });

  it('says a picked playlist ProPresenter no longer has could not be read, with no lines for its songs', async () => {
    const statePath = join(await newFolder(), 'propresenter-picks.json');
    const first = await proRig({ cuePoints: CHECKED_SET, statePath });
    const { set } = await first.producer.snapshot(loaded);
    await rig!.close();
    setRig(undefined);
    await picksStore(statePath).save(set!, { id: '00000000-0000-0000-0000-000000000000', name: 'Gone Playlist' });

    const { row } = await proRig({ cuePoints: CHECKED_SET, statePath });

    const gone = fileCheck({ problems: ['Gone Playlist: could not be read from ProPresenter'] });
    expect((await row(sameCheck(gone))).check).toEqual(gone);
    const status = await rig!.connectionsStatus(({ connections }) => connections.some((row) => row.name === 'propresenter' && sameCheck(gone)(row)));
    expect(status.connections.find((row) => row.name === 'propresenter')?.check).toEqual(gone);
  });

  it('asks again for a presentation whose read answers 500 once, so its song matches with no line of its own', async () => {
    setPro(await startFakeProPresenter());
    pro!.answerReads(THERE_IS_FREEDOM, 500);

    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(OCTOBER_25_LINES);
    expect(pro!.requests.filter(({ path }) => path === `/v1/presentation/${THERE_IS_FREEDOM}`).length).toBeGreaterThanOrEqual(2);
  });

  it('says a presentation whose read answers 500 on every try could not be read, naming the song and the status, as a problem and not a line it cannot match', async () => {
    setPro(await startFakeProPresenter());
    pro!.answerReads(THERE_IS_FREEDOM, 500, 500, 500);

    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(
      fileCheck({
        names: ['House of the Lord: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
        problems: ['There Is Freedom: presentation could not be read, ProPresenter answered 500; press Refresh'],
      }),
    );
    expect(pro!.requests.filter(({ path }) => path === `/v1/presentation/${THERE_IS_FREEDOM}`)).toHaveLength(3);
  });

  // The song's own presentation may be the one that could not be read, so another item that only carries the song's
  // title does not stand in for it: the problem stays, and a Refresh may read the song's own (setlist-controller#579).
  it("keeps the could-not-be-read problem of a song whose item failed its read, over another item that carries the song's title", async () => {
    setPro(await startFakeProPresenter());
    pro!.answerReads(THERE_IS_FREEDOM, 500, 500, 500);
    pro!.renameItem(OCTOBER_25.id, LOOP, 'There Is Freedom');

    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(
      fileCheck({
        names: ['House of the Lord: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
        problems: ['There Is Freedom: presentation could not be read, ProPresenter answered 500; press Refresh'],
      }),
    );
  });

  it("names a song whose read kept failing by its playlist item's name less the arrangement, so the item House of the Lord - [ Full ] names House of the Lord", async () => {
    setPro(await startFakeProPresenter());
    pro!.answerReads(HOUSE_OF_THE_LORD, 503, 503, 503);

    const { shown } = await pickedRig(OCTOBER_11.id);

    expect(shown.check).toEqual(
      fileCheck({
        names: ['There Is Freedom: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'],
        problems: ['House of the Lord: presentation could not be read, ProPresenter answered 503; press Refresh'],
      }),
    );
  });

  it('asks once for a presentation whose read answers 404, and says its song has no presentation', async () => {
    setPro(await startFakeProPresenter());
    pro!.answerReads(THERE_IS_FREEDOM, 404);

    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(unmatched('There Is Freedom: no presentation or playlist item of its name', 'House of the Lord: no presentation or playlist item of its name', 'Prayer: no presentation or playlist item of its name', 'No Such Song: no presentation or playlist item of its name'));
    expect(pro!.requests.filter(({ path }) => path === `/v1/presentation/${THERE_IS_FREEDOM}`)).toHaveLength(1);
  });

  const readsOf = (path: string) => pro!.requests.filter((request) => request.path === path).length;

  it("asks again for the picked playlist when its read answers 500 once, so every song keeps its slides", async () => {
    setPro(await startFakeProPresenter());
    pro!.answerPath(`/v1/playlist/${OCTOBER_25.id}`, 500);

    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(OCTOBER_25_LINES);
  });

  it('says the picked playlist could not be read when it answers 500 on every try, after 3 tries', async () => {
    setPro(await startFakeProPresenter());
    pro!.answerPath(`/v1/playlist/${OCTOBER_25.id}`, 500, 500, 500);

    const { shown } = await pickedRig(OCTOBER_25.id);

    expect(shown.check).toEqual(fileCheck({ problems: [`${OCTOBER_25.label}: could not be read from ProPresenter`] }));
    expect(readsOf(`/v1/playlist/${OCTOBER_25.id}`)).toBe(3);
  });

  // A ProPresenter 22.1 that quit and opened again on 2026-12-25 answered /version about 7 s before its reads
  // stopped answering 500 (setlist-controller#351).
  describe('a read that still answers 500 after its tries', () => {
    const HOLY_FOREVER_READ = `/v1/presentation/${HOLY_FOREVER}`;
    const HOLY_FOREVER_FAILED = 'Holy Forever: presentation could not be read, ProPresenter answered 500; press Refresh';
    const problemsOf = ({ check }: Connection) => (check.kind === 'unmatched' ? check.problems : []);
    // The November 8 set, armed inside Ancient Gates' Verse 1, from 16, whose slides are 1, then 2 at 20.
    const november8 = async (refused?: string[]) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      if (refused) pro!.refuseReads(500, refused);
      return armedRig({ position: 18, playlist: NOVEMBER_8.id, cuePoints: NOVEMBER_8_CUE_POINTS });
    };
    // The time moved on by that many polls, one at a time, with every answer read and
    // ProPresenter's heartbeat still coming.
    const polls = async (clock: { advance(ms: number): void }, count: number) => {
      for (let poll = 0; poll < count; poll += 1) {
        clock.advance(POLL_MS);
        await pro!.idle();
        await pro!.heartbeat();
      }
    };

    it('is read once ProPresenter answers, 10 s after it came back from a restart, with no Refresh, and the next slide due goes out', async () => {
      const { clock, next, latest, play, triggers } = await november8();
      await pro!.streaming();
      const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
      await pro!.stop();
      await offline;
      await pro!.start();
      pro!.refuseReads(500);
      const online = next((snapshot) => proRow(snapshot)?.connection === 'online');
      clock.advance(POLL_MS);
      await online;

      await polls(clock, 5);
      expect(problemsOf(await latest())).toEqual([`${NOVEMBER_8.label}: could not be read from ProPresenter`]);
      pro!.refuseReads(null);
      await polls(clock, 1);

      await vi.waitFor(async () => expect(problemsOf(await latest())).toEqual([]), { interval: 5 });
      await play(2, 20);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 2)]);
    });

    it('is read once it answers when it is one presentation, while a song that never answers stays named, and neither takes the other song out', async () => {
      const ANCIENT_GATES_READ = `/v1/presentation/${ANCIENT_GATES}`;
      const { clock, latest, play, triggers } = await november8([ANCIENT_GATES_READ, HOLY_FOREVER_READ]);
      expect(problemsOf(await latest())).toEqual(['Ancient Gates: presentation could not be read, ProPresenter answered 500; press Refresh', HOLY_FOREVER_FAILED]);

      pro!.refuseReads(500, [HOLY_FOREVER_READ]);
      await polls(clock, 1);

      await vi.waitFor(async () => expect(problemsOf(await latest())).toEqual([HOLY_FOREVER_FAILED]), { interval: 5 });
      // From then on the broken one alone is asked for, and it changes nothing.
      const before = pro!.requests.length;
      await polls(clock, 3);
      expect(new Set(pro!.requests.slice(before).map(({ path }) => path))).toEqual(new Set([HOLY_FOREVER_READ]));
      expect(problemsOf(await latest())).toEqual([HOLY_FOREVER_FAILED]);
      await play(2, 20);
      expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 2)]);
    });

    it('is read once it answers when it is the playlists, so the row has them to pick from with no Refresh', async () => {
      setPro(await startFakeProPresenter());
      pro!.refuseReads(500, ['/v1/playlists']);
      const { clock, row, latest } = await proRig({ cuePoints: CHECKED_SET });
      await row((row) => row.connection === 'online' && beforePick(row));
      await pro!.idle();
      expect((await latest()).pick?.options).toEqual([]);

      pro!.refuseReads(null);
      await polls(clock, 1);

      await row((row) => row.pick?.options.some(({ id }) => id === OCTOBER_25.id) ?? false);
    });

    it('is read once it answers when it is a library, so the slide timing titles are checked with no Refresh', async () => {
      const slideTiming = join(await newFolder(), 'slide-timing.json');
      await writeFile(slideTiming, JSON.stringify({ 'Holy Forevr': [{ section: 'Verse 1', changes: [2] }] }));
      setPro(await startFakeProPresenter());
      pro!.refuseReads(500, ['/v1/library/Default']);
      const { clock, row, shown } = await pickedRig(OCTOBER_25.id, CHECKED_SET, slideTiming);
      expect(problemsOf(shown)).toEqual(["slide timing Holy Forevr: not checked, ProPresenter's libraries could not be read"]);

      pro!.refuseReads(null);
      await polls(clock, 1);

      await row((row) => problemsOf(row).includes("Holy Forevr: slide timing for no song in the set or in ProPresenter's libraries"));
    });

    it('holds up no slide while it is asked for and gets no answer', async () => {
      const { clock, play } = await november8([HOLY_FOREVER_READ]);
      const asked = readsOf(HOLY_FOREVER_READ);
      pro!.hang();
      clock.advance(POLL_MS);
      await vi.waitFor(() => expect(readsOf(HOLY_FOREVER_READ)).toBe(asked + 1), { interval: 5 });

      await play(2, 20);

      await vi.waitFor(() => expect(pro!.triggers()).toEqual([trigger(ANCIENT_GATES, 2)]), { interval: 5, timeout: 500 });
      pro!.answer();
    });

    type Started = Awaited<ReturnType<typeof november8>>;
    it.each([
      {
        when: 'ProPresenter goes offline',
        stop: async ({ next }: Started) => {
          const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
          await pro!.streaming();
          // Every request is held from here, so the poll below finds it offline still.
          pro!.hang();
          pro!.dropStreams();
          await offline;
        },
        settled: () => vi.waitFor(() => expect(pro!.requests.at(-1)?.path).toBe('/version'), { interval: 5 }),
      },
      {
        when: 'another playlist is picked',
        stop: async ({ producer, row }: Started) => {
          producer.send({ kind: 'pick', target: 'propresenter', choice: OCTOBER_11.id });
          await row((row) => row.pick?.picked?.id === OCTOBER_11.id && row.check.kind === 'unmatched' && !row.check.problems.includes(HOLY_FOREVER_FAILED));
          await pro!.idle();
        },
        settled: () => pro!.idle(),
      },
      {
        when: 'the server stops',
        stop: async () => {
          await rig!.close();
          setRig(undefined);
        },
        settled: () => pro!.idle(),
      },
    ])('is asked for at each poll, and no longer once $when', async ({ stop, settled }) => {
      const started = await november8([HOLY_FOREVER_READ]);
      const { clock } = started;
      const asked = readsOf(HOLY_FOREVER_READ);
      await polls(clock, 2);
      expect(readsOf(HOLY_FOREVER_READ)).toBe(asked + 2);

      await stop(started);
      clock.advance(POLL_MS);
      await settled();

      expect(readsOf(HOLY_FOREVER_READ)).toBe(asked + 2);
    });
  });

  it('asks again for the playlists when a Refresh finds them answering 500 once, so the pick list gets the new one', async () => {
    setPro(await startFakeProPresenter());
    const { producer, row } = await pickedRig(OCTOBER_25.id);
    pro!.listNovember8();
    pro!.answerPath('/v1/playlists', 500);

    producer.send({ kind: 'refresh' });

    await row((row) => row.pick?.options.some(({ id }) => id === NOVEMBER_8.id) ?? false);
  });

  it('runs again on each pick, against the playlist picked', async () => {
    const { producer, row, shown } = await pickedRig(OCTOBER_25.id);
    expect(shown.check).toEqual(OCTOBER_25_LINES);
    const before = pro!.requests.length;

    producer.send({ kind: 'pick', target: 'propresenter', choice: OCTOBER_11.id });

    await row(sameCheck(OCTOBER_11_LINES));
    expect(pro!.requests.slice(before).map(({ path }) => path)).toContain(`/v1/playlist/${OCTOBER_11.id}`);
  });

  it('shows the notes for expected behaviour under "Notes:", after "Cannot match:", which holds only what cannot match', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    const withMissing: CuePoint[] = [...NOVEMBER_8_CUE_POINTS, { name: '3 - Verse 1 (No Such Song)', time: 72 }, { name: '3 - End', time: 88 }];

    const { shown } = await pickedRig(NOVEMBER_8.id, withMissing);
    const markup = renderToStaticMarkup(createElement(CheckResult, { check: shown.check }));
    const text = markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const listed = (className: string) => [...markup.matchAll(new RegExp(`<li class="${className}">([^<]*)</li>`, 'g'))].map(([, line]) => line);

    expect(listed('check-unmatched-name')).toEqual(['No Such Song: no presentation or playlist item of its name']);
    expect(listed('check-note')).toEqual([
      'Ancient Gates: no group Count Off, shows slide 1',
      'Ancient Gates: no group Intro, shows slide 1',
      'Ancient Gates: no group Turnaround, clears',
      'Ancient Gates: no group Interlude, clears',
      'Ancient Gates: no group End, clears',
      'Holy Forever: no group Count Off, shows slide 1',
      'Holy Forever: meter not read yet',
      UNNAMED_11,
      UNNAMED_12,
    ]);
    expect(text).toMatch(/^Cannot match: No Such Song: no presentation or playlist item of its name Notes: Ancient Gates: no group Count Off, shows slide 1 /);
  });

  // Each song is judged on bars by the time signature Live reported while the playhead sat inside it
  // (setlist-controller#293): Ancient Gates in 6/8, a bar of 3 quarter-note beats, whose 9-beat Verse 3
  // is 3 bars for its 3 slides, then Holy Forever in 4/4, whose 12-beat Verse 1 is 3 bars for its 4.
  describe("each song's own meter", () => {
    const notesOf = (check: PreServiceCheck) => ('notes' in check ? check.notes : []);
    const onBeatsLines = (check: PreServiceCheck) => notesOf(check).filter((line) => line.endsWith('changed on beats'));
    const meterLines = (check: PreServiceCheck) => notesOf(check).filter((line) => line.endsWith('meter not read yet'));
    const timingProblems = (check: PreServiceCheck) => (check.kind === 'unmatched' ? check.problems.filter((line) => line.includes('slide timing')) : []);
    const same = (lines: string[], expected: string[]) => JSON.stringify(lines) === JSON.stringify(expected);

    const MIXED_METERS: CuePoint[] = [
      { name: '1 - Count Off (Ancient Gates)', time: 0 },
      { name: '1 - Verse 1', time: 6 },
      { name: '1 - Verse 3', time: 18 },
      { name: '1 - End', time: 27 },
      { name: '2 - Count Off (Holy Forever)', time: 32 },
      { name: '2 - Verse 1', time: 40 },
      { name: '2 - End', time: 52 },
    ];
    const HOLY_FOREVER_ON_BEATS = 'Holy Forever: Verse 1 has 4 slides in 3 bars, changed on beats';
    const HOLY_FOREVER_OUTSIDE = "Holy Forever: slide timing Verse 1 1, change 3.5 is outside the section's 3 bars";
    const SLIDE_TIMING = {
      // 2.5 bars of 6/8 is beat 7.5, inside the 9-beat Verse 3.
      'Ancient Gates': [{ section: 'Verse 3', changes: [1, 2.5] }],
      // 3.5 bars of 4/4 is beat 14, past the 12-beat Verse 1.
      'Holy Forever': [{ section: 'Verse 1', changes: [1, 2, 3.5] }],
    };
    // Live stopped in one song in its own meter, then the playhead moved into the other song and Live
    // reporting that song's meter. Before the move, the song the playhead has not been in is unread,
    // and only Holy Forever, in 4/4, has a note or a slide timing problem once it is read.
    const WALKS = [
      {
        walk: 'from Ancient Gates in 6/8 into Holy Forever in 4/4',
        start: { playing: false, position: 10, signature: { numerator: 6, denominator: 8 } },
        unread: 'Holy Forever',
        to: { position: 44, numerator: 4, denominator: 4 },
        holyForeverBefore: false,
      },
      {
        walk: 'from Holy Forever in 4/4 into Ancient Gates in 6/8',
        start: { playing: false, position: 44, signature: { numerator: 4, denominator: 4 } },
        unread: 'Ancient Gates',
        to: { position: 10, numerator: 6, denominator: 8 },
        holyForeverBefore: true,
      },
    ];

    // A rig on MIXED_METERS with Live set up as given, and the November 8 playlist picked, once the
    // row shows the check run after the pick.
    async function meterRig(setup: LiveSetup, slideTiming?: string) {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      return pickedRig(NOVEMBER_8.id, MIXED_METERS, slideTiming, setup);
    }

    it.each(WALKS)('notes "changed on beats" by each song\'s own meter, and "meter not read yet" for a song the playhead has not been in, walking $walk', async ({ start, unread, to, holyForeverBefore }) => {
      const { row, next, shown } = await meterRig(start);

      expect(meterLines(shown.check)).toEqual([`${unread}: meter not read yet`]);
      expect(onBeatsLines(shown.check)).toEqual(holyForeverBefore ? [HOLY_FOREVER_ON_BEATS] : []);

      await walkStopped(next, to);

      const after = await row((row) => meterLines(row.check).length === 0 && same(onBeatsLines(row.check), [HOLY_FOREVER_ON_BEATS]));
      expect(onBeatsLines(after.check)).toEqual([HOLY_FOREVER_ON_BEATS]);
    });

    it.each(WALKS)("judges the slide timing file's changes by each song's own meter, and skips the bars of a song the playhead has not been in, walking $walk", async ({ start, to, holyForeverBefore }) => {
      const slideTiming = join(await newFolder(), 'slide-timing.json');
      await writeFile(slideTiming, JSON.stringify(SLIDE_TIMING));
      const { row, next, shown } = await meterRig(start, slideTiming);

      expect(timingProblems(shown.check)).toEqual(holyForeverBefore ? [HOLY_FOREVER_OUTSIDE] : []);

      await walkStopped(next, to);

      const after = await row((row) => meterLines(row.check).length === 0 && same(timingProblems(row.check), [HOLY_FOREVER_OUTSIDE]));
      expect(timingProblems(after.check)).toEqual([HOLY_FOREVER_OUTSIDE]);
    });

    // While Live plays, it reports the next song's signature before the first position past the
    // change, with the last position it reported still inside the song it leaves (setlist-controller#284).
    it("keeps Ancient Gates in 6/8 when Live, playing across its End, reports Holy Forever's 4/4 before the playhead's move past it", async () => {
      const { row, next } = await meterRig({ playing: true, position: 26, signature: { numerator: 6, denominator: 8 } });
      const reported = next((snapshot) => snapshot.position === 26.5);
      rig!.live.setPosition(26.5);
      await reported;

      // 300 ms at 120 BPM carries the playhead 0.6 beats on, to 27.1, past Ancient Gates' End on 27.
      rig!.clock.advance(300);
      rig!.live.setSignature(4, 4);
      rig!.live.setPosition(29);
      rig!.live.setPosition(44);
      rig!.live.setPlaying(false);

      const after = await row((row) => meterLines(row.check).length === 0 && onBeatsLines(row.check).includes(HOLY_FOREVER_ON_BEATS));
      expect(onBeatsLines(after.check)).toEqual([HOLY_FOREVER_ON_BEATS]);
    });

    it('forgets every song\'s meter on a new set from Live, but the song the playhead sits in keeps Live\'s', async () => {
      const { start, to } = WALKS[0]!;
      const { row, next } = await meterRig(start);
      await walkStopped(next, to);
      await row((row) => meterLines(row.check).length === 0 && same(onBeatsLines(row.check), [HOLY_FOREVER_ON_BEATS]));

      // The operator renames Ancient Gates' Verse 1 in Live, with the playhead still in Holy Forever.
      rig!.live.setCuePoints(MIXED_METERS.map((cuePoint) => (cuePoint.time === 6 ? { ...cuePoint, name: '1 - Verse 2' } : cuePoint)));
      await rig!.advanceConnected(5000);

      const forgotten = await row((row) => same(meterLines(row.check), ['Ancient Gates: meter not read yet']));
      expect(onBeatsLines(forgotten.check)).toEqual([HOLY_FOREVER_ON_BEATS]);
    });

    it("names a section with more slides than whole beats as a problem in a song whose meter is not read yet, since beats do not wait on its meter", async () => {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      // MIXED_METERS with Holy Forever's Verse 1, 4 slides, cut to 3 beats, 40 to 43.
      const shortVerse1 = MIXED_METERS.map((cuePoint) => (cuePoint.name === '2 - End' ? { ...cuePoint, time: 43 } : cuePoint));
      const { shown } = await pickedRig(NOVEMBER_8.id, shortVerse1, undefined, WALKS[0]!.start);
      const problems = (check: PreServiceCheck) => (check.kind === 'unmatched' ? check.problems : []);

      expect(meterLines(shown.check)).toEqual(['Holy Forever: meter not read yet']);
      expect(problems(shown.check)).toEqual(['Holy Forever: Verse 1 has 4 slides in 3 beats, needs a slide timing entry']);
      expect(onBeatsLines(shown.check).filter((line) => line.startsWith('Holy Forever'))).toEqual([]);
    });
  });

  it('gives no "changed on beats" note for a one-slide group in a section shorter than a bar', async () => {
    setPro(await startFakeProPresenter());
    pro!.listNovember8();
    // Holy Forever's Tag group holds one slide, here on a 2-beat Tag.
    const shortTag: CuePoint[] = [
      { name: '1 - Verse 1 (Holy Forever)', time: 0 },
      { name: '1 - Tag', time: 16 },
      { name: '1 - Chorus 1', time: 18 },
      { name: '1 - End', time: 34 },
    ];
    const notes = (check: PreServiceCheck) => (check.kind === 'not-checked' ? [] : check.notes);

    const { shown } = await pickedRig(NOVEMBER_8.id, shortTag);

    // The check ran: it notes Holy Forever's group 11.
    expect(notes(shown.check)).toContain(UNNAMED_11);
    expect(notes(shown.check)).not.toContain('Holy Forever: meter not read yet');
    expect(notes(shown.check).filter((line) => line.endsWith('changed on beats'))).toEqual([]);
  });

  // A group with more slides than its section has whole beats loses the slides the even split puts at
  // or past the section's end, so the check names the section as a problem in place of its "changed on
  // beats" note: Ancient Gates on SLIDES_CUE_POINTS with a 2-beat Verse 3, 112 to 114, whose group holds
  // 3 slides (indexes 7, 8 and 9).
  describe('a section with more slides than whole beats', () => {
    const TWO_BEAT_VERSE_3: CuePoint[] = [...SLIDES_CUE_POINTS.slice(0, 5), { name: '1 - End', time: 114 }];
    const NEEDS_ENTRY = 'Ancient Gates: Verse 3 has 3 slides in 2 beats, needs a slide timing entry';
    const ANCIENT_GATES_NOTES = ['Ancient Gates: no group Intro, shows slide 1', 'Ancient Gates: 1 section Chorus 1, 3 groups', 'Ancient Gates: no group End, clears'];

    // A rig on the cue points given with the November 8 playlist picked, and a slide timing file of
    // the entries given, once the row shows the check run after the pick.
    async function beatsRig(cuePoints: CuePoint[], slideTiming?: unknown) {
      setPro(await startFakeProPresenter());
      pro!.listNovember8();
      let path: string | undefined;
      if (slideTiming !== undefined) {
        path = join(await newFolder(), 'slide-timing.json');
        await writeFile(path, JSON.stringify(slideTiming));
      }
      return pickedRig(NOVEMBER_8.id, cuePoints, path);
    }

    it('names a 2-beat Verse 3 with 3 slides as a problem that needs a slide timing entry, and gives it no "changed on beats" note', async () => {
      const { shown } = await beatsRig(TWO_BEAT_VERSE_3);

      expect(shown.check).toEqual(fileCheck({ problems: [NEEDS_ENTRY], notes: ANCIENT_GATES_NOTES }));
    });

    it("gives no problem for that Verse 3 when its slide timing entry gives its changes, on beats 1 and 1.5", async () => {
      const { shown } = await beatsRig(TWO_BEAT_VERSE_3, { 'Ancient Gates': [{ section: 'Verse 3', changes: [0.25, 0.375] }] });

      expect(shown.check).toEqual(matched(...ANCIENT_GATES_NOTES));
    });

    it("keeps the problem for that Verse 3 when its slide timing entry's changes go down, before the entry's own problem", async () => {
      const { shown } = await beatsRig(TWO_BEAT_VERSE_3, { 'Ancient Gates': [{ section: 'Verse 3', changes: [0.375, 0.25] }] });

      expect(shown.check).toEqual(fileCheck({ problems: [NEEDS_ENTRY, 'Ancient Gates: slide timing Verse 3 1, changes must go up'], notes: ANCIENT_GATES_NOTES }));
    });
  });
});
