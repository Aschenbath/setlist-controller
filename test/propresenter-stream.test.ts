import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { startFakeProPresenter } from './fake-propresenter.ts';
import { armedRig, CHORUS, CHORUS_TEXT, closeAfterEach, LIVE_SLIDE, OCTOBER_25, POLL_MS, pro, proRig, proRow, sameLines, setPro, steadyHeartbeat, STREAM, streamRequests, streamRig, THERE_IS_FREEDOM, trigger, VERSE_3, VERSE_3_TEXT } from './propresenter-harness.ts';

// The ProPresenter target (test/propresenter-harness.ts): the status stream.

closeAfterEach();

// The row's line while the status stream is quiet, after the slide text.
const QUIET_LINE = 'slide text not live, status stream quiet';
// A status/slide frame of a made-up slide and its next.
const slideFrame = (current: string, next: string) => ({ url: 'status/slide', data: { current: { text: current }, next: { text: next } } });

describe('the status stream', () => {
  it('opens once ProPresenter is online, asking for the slide and the current presentation alone', async () => {
    await streamRig();

    expect(streamRequests()).toEqual([{ method: 'POST', path: STREAM, body: ['status/slide', 'presentation/current'] }]);
  });

  it('shows the current and the next slide text on the row at each slide change', async () => {
    const { row, latest } = await streamRig();
    expect((await latest()).state).toEqual([]);

    await pro!.send(CHORUS);
    expect((await row((row) => row.state.length > 0)).state).toEqual(CHORUS_TEXT);

    await pro!.send(VERSE_3);
    expect((await row((row) => sameLines(row.state, VERSE_3_TEXT))).state).toEqual(VERSE_3_TEXT);
  });

  it('shows no slide text after a clear, whether the slide or the current presentation reports it', async () => {
    const { row, next } = await streamRig();
    const cleared = () => next((snapshot) => proRow(snapshot)?.state.length === 0);
    await pro!.send(CHORUS);
    await row((row) => sameLines(row.state, CHORUS_TEXT));

    // The recorded clear's status/slide, with no current slide and no next.
    let clear = cleared();
    await pro!.send(158330);
    await clear;

    const shown = next((snapshot) => sameLines(proRow(snapshot)?.state ?? [], CHORUS_TEXT));
    await pro!.send(CHORUS);
    await shown;
    // The same clear's presentation/current, with no presentation, alone: some clears brought no
    // status/slide.
    clear = cleared();
    await pro!.send(158238);
    expect(proRow(await clear)).toMatchObject({ connection: 'online', state: [] });
  });

  it('shows offline when the stream drops, and reconnects on the next poll and shows the slide text again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { row, next, clock } = await streamRig();
    await pro!.send(CHORUS);
    await row((row) => sameLines(row.state, CHORUS_TEXT));

    const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
    pro!.dropStreams();
    expect(proRow(await offline)).toMatchObject({
      connection: 'offline',
      problems: [`ProPresenter could not be reached at 127.0.0.1:${pro!.port}: the status stream dropped.`],
      state: [],
    });

    const online = next((snapshot) => proRow(snapshot)?.connection === 'online');
    clock.advance(POLL_MS);
    expect(proRow(await online)).toMatchObject({ connection: 'online', problems: [], state: [] });
    await pro!.streaming();
    expect(streamRequests()).toHaveLength(2);

    await pro!.send(VERSE_3);
    expect((await row((row) => sameLines(row.state, VERSE_3_TEXT))).state).toEqual(VERSE_3_TEXT);
  });

  it('shows offline when the stream request gets no answer within the timeout, and reconnects once ProPresenter answers', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // /version answers, and the stream request is held; the rig's request timeout is 1 s.
    setPro(await startFakeProPresenter());
    pro!.hangStreams();
    const { row, next, clock } = await proRig();

    const offline = await row((row) => row.connection === 'offline' && row.problems.length > 0);
    expect(offline).toMatchObject({ problems: [`ProPresenter could not be reached at 127.0.0.1:${pro!.port}: no answer within 1 s.`], state: [] });
    expect(streamRequests()).toHaveLength(1);

    pro!.answer();
    const online = next((snapshot) => proRow(snapshot)?.connection === 'online');
    clock.advance(POLL_MS);
    expect(proRow(await online)).toMatchObject({ connection: 'online', problems: [] });
    await pro!.streaming();
    expect(streamRequests()).toHaveLength(2);
  });

  it('holds an answered stream open past the request timeout', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { row, latest } = await streamRig();

    // The rig's request timeout is 1 s, on a real timer, so the wait is real time too.
    await new Promise((resolve) => setTimeout(resolve, 1500));

    expect(await latest()).toMatchObject({ connection: 'online', problems: [] });
    await pro!.send(CHORUS);
    expect(await row((row) => sameLines(row.state, CHORUS_TEXT))).toMatchObject({ connection: 'online', problems: [], state: CHORUS_TEXT });
  });

  it('stays online when the stream sends nothing for 10 s while /version answers, asks /version once and opens the stream again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { producer, clock, latest } = await streamRig();
    const versions = () => pro!.requests.filter(({ path }) => path === '/version').length;
    const start = producer.received.length;

    // ProPresenter's heartbeat counts as a frame, so 16 s with one every 8 s asks nothing.
    await pro!.heartbeat();
    clock.advance(8000);
    await pro!.heartbeat();
    clock.advance(8000);
    await pro!.idle();
    const before = versions();
    expect(streamRequests()).toHaveLength(1);

    clock.advance(10_000);

    await vi.waitFor(() => expect(streamRequests()).toHaveLength(2), { interval: 5 });
    await pro!.streaming();
    expect(versions()).toBe(before + 1);
    expect(await latest()).toMatchObject({ connection: 'online', problems: [] });
    expect(producer.received.slice(start).map((snapshot) => proRow(snapshot)?.connection)).not.toContain('offline');
  });

  // Each reopen counts its wait from the reopened stream's open, so the clock moves from there.
  const reopenAfter = async (clock: { advance(ms: number): void }, ms: number, streams: number) => {
    clock.advance(ms - 1);
    await pro!.idle();
    expect(streamRequests()).toHaveLength(streams - 1);
    clock.advance(1);
    await vi.waitFor(() => expect(streamRequests()).toHaveLength(streams), { interval: 5 });
    await pro!.streaming();
  };

  it('opens a quiet stream again after 10 s, then 20 s, 40 s, 60 s and 60 s of silence, and after 10 s again once its heartbeat is steady', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, latest } = await streamRig();
    pro!.loseHeartbeat();

    await reopenAfter(clock, 10_000, 2);
    await reopenAfter(clock, 20_000, 3);
    await reopenAfter(clock, 40_000, 4);
    await reopenAfter(clock, 60_000, 5);
    await reopenAfter(clock, 60_000, 6);
    await steadyHeartbeat(clock);
    await reopenAfter(clock, 10_000, 7);

    expect(await latest()).toMatchObject({ connection: 'online', problems: [] });
  });

  it('keeps the slide text while the stream is quiet and says it is not live, until its heartbeat is steady', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, row } = await streamRig();
    pro!.loseHeartbeat();
    await pro!.send(CHORUS);
    await row((row) => sameLines(row.state, CHORUS_TEXT));

    clock.advance(10_000);
    const quiet = await row((row) => row.state.length === CHORUS_TEXT.length + 1);
    expect(quiet).toMatchObject({ connection: 'online', problems: [], state: [...CHORUS_TEXT, QUIET_LINE] });

    await pro!.streaming();
    await steadyHeartbeat(clock);
    expect(await row((row) => sameLines(row.state, CHORUS_TEXT))).toMatchObject({ connection: 'online', state: CHORUS_TEXT });
  });

  // A rig whose ProPresenter has no heartbeat but still sent the Chorus after the quiet began, so the
  // row shows it with no quiet line. The clock stands at the frame.
  async function slidesButNoHeartbeat() {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const started = await streamRig();
    pro!.loseHeartbeat();
    await pro!.send(VERSE_3);
    started.clock.advance(10_000);
    await started.row((row) => sameLines(row.state, [...VERSE_3_TEXT, QUIET_LINE]));
    // The reopened stream sends the slide it opens over, which says nothing about the ones after it.
    await pro!.streaming();
    expect((await started.latest()).state).toEqual([...VERSE_3_TEXT, QUIET_LINE]);
    started.clock.advance(2000);
    await pro!.send(CHORUS);
    expect((await started.latest()).state).toEqual(CHORUS_TEXT);
    return started;
  }

  it('does not call the slide text not live, or blink, with no heartbeat and a slide every 12 s, nor while one slide stays up', async () => {
    const { clock, producer, latest } = await slidesButNoHeartbeat();
    const start = producer.received.length;
    let streams = streamRequests().length;

    for (const [shown, text] of [[VERSE_3, VERSE_3_TEXT], [CHORUS, CHORUS_TEXT], [VERSE_3, VERSE_3_TEXT], [CHORUS, CHORUS_TEXT]] as const) {
      await reopenAfter(clock, 10_000, (streams += 1));
      clock.advance(2000);
      await pro!.send(shown);
      expect((await latest()).state).toEqual(text);
    }
    // The Chorus stays up, and each check, still 10 s apart, finds it showing.
    for (let check = 0; check < 4; check += 1) await reopenAfter(clock, 10_000, (streams += 1));
    await pro!.idle();

    expect((await latest()).state).toEqual(CHORUS_TEXT);
    expect(producer.received.slice(start).map((snapshot) => proRow(snapshot)!.state)).not.toContainEqual(expect.arrayContaining([QUIET_LINE]));
  });

  // The slide moves on with no frame, or cannot be read, after a check that found the Chorus showing.
  it.each([
    { found: "the reopened stream's own slide", change: () => pro!.showSlide(VERSE_3), text: VERSE_3_TEXT },
    {
      found: 'the live slide read',
      change: () => {
        pro!.lateOpeningSlide();
        pro!.showSlide(VERSE_3);
      },
      text: VERSE_3_TEXT,
    },
    { found: 'a screen cleared', change: () => pro!.clearSlide(), text: [] },
    {
      found: 'a read that fails',
      change: () => {
        pro!.lateOpeningSlide();
        pro!.answerPath(LIVE_SLIDE, 500);
      },
      text: CHORUS_TEXT,
    },
    { found: 'a stream that does not open again', change: () => pro!.answerStreams(500), text: CHORUS_TEXT },
  ])('says the slide text is not live within 10 s once the stream stops sending slides, by $found', async ({ change, text }) => {
    const { clock, row, latest } = await slidesButNoHeartbeat();
    await reopenAfter(clock, 10_000, streamRequests().length + 1);
    await pro!.idle();
    expect((await latest()).state).toEqual(CHORUS_TEXT);

    change();
    clock.advance(10_000);

    await row((row) => sameLines(row.state, [...text, QUIET_LINE]));
  });

  it('goes offline 10 s after the last frame when ProPresenter stops answering, after longer waits before', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, next } = await streamRig();
    pro!.loseHeartbeat();
    await reopenAfter(clock, 10_000, 2);
    await reopenAfter(clock, 20_000, 3);
    await reopenAfter(clock, 40_000, 4);
    clock.advance(6000);
    await pro!.heartbeat();
    pro!.hang();
    const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
    clock.advance(10_000);
    expect(proRow(await offline)!.state).toEqual([]);
    pro!.answer();
  });

  // The degraded ProPresenter of setlist-controller#331: a heartbeat every 10 to 23 s, for hours.
  it('holds the quiet warning through a heartbeat every 10 to 23 s, with one more check and one log line in all, then clears it once the heartbeat is steady', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, producer, latest } = await streamRig();
    await pro!.send(CHORUS);
    await pro!.idle();
    const lists = () => pro!.requests.filter(({ path }) => path === '/v1/playlists').length;
    const quietLines = () => errors.mock.calls.filter(([line]) => /sent nothing for|sends its heartbeat/.test(String(line))).length;
    const before = lists();
    const start = producer.received.length;

    for (const gap of [14, 23, 10, 18, 23, 12]) {
      // A stop 12 s in, so a probe is answered inside the gap it falls in.
      for (const seconds of [Math.min(gap, 12), gap - 12]) {
        if (seconds <= 0) continue;
        clock.advance(seconds * 1000);
        await pro!.idle();
      }
      await pro!.heartbeat();
    }

    expect((await latest()).state).toEqual([...CHORUS_TEXT, QUIET_LINE]);
    const states = producer.received.slice(start).map((snapshot) => proRow(snapshot)!.state.includes(QUIET_LINE));
    expect(states.slice(states.indexOf(true))).not.toContain(false);
    expect(lists() - before).toBe(1);
    expect(quietLines()).toBe(1);

    await steadyHeartbeat(clock);
    await pro!.idle();
    expect((await latest()).state).toEqual(CHORUS_TEXT);
    expect(lists() - before).toBe(2);
    expect(quietLines()).toBe(2);
  });

  it('logs one line when the stream goes quiet and one when its heartbeat comes back, with none for each reopen', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, latest } = await streamRig();
    pro!.loseHeartbeat();
    const where = `127.0.0.1:${pro!.port}`;

    await reopenAfter(clock, 10_000, 2);
    await reopenAfter(clock, 20_000, 3);
    await reopenAfter(clock, 40_000, 4);
    await steadyHeartbeat(clock);
    await latest();

    expect(errors.mock.calls.map(([line]) => String(line)).filter((line) => !/ (opened|no heartbeat) /.test(line))).toEqual([
      expect.stringContaining(
        `Setlist server: ProPresenter's status stream at ${where} sent nothing for 10 s while its API still answers: ProPresenter stays online, its slide text is not live, and the server reopens the stream until its heartbeat is steady again. No heartbeat since 20`,
      ),
      `Setlist server: ProPresenter's status stream at ${where} sends its heartbeat steadily again.`,
    ]);
  });

  // The evidence of setlist-controller#336: when the stream opened and when its heartbeat stopped, each
  // by the wall clock, which moves here with the rig's clock from 09:00:00 local time.
  async function loggedRig() {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 6, 9, 0, 0) });
    onTestFinished(() => void vi.useRealTimers());
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const started = await streamRig();
    const advance = (ms: number) => {
      vi.setSystemTime(Date.now() + ms);
      started.clock.advance(ms);
    };
    // The openings and the gaps in the log, as local times, whichever line holds them, and those lines.
    const lines = () => errors.mock.calls.map(([line]) => String(line)).filter((line) => / (opened at|no heartbeat for) /.test(line));
    const events = () => lines().flatMap((line) => [...line.matchAll(/(opened at|no heartbeat for [\d.]+ s from) \d{4}-\d\d-\d\dT([\d:.]+)/g)].map(([, what, time]) => `${what} ${time}`));
    return { ...started, advance, lines, events };
  }

  it('logs when the stream opens, at once, and nothing for a steady heartbeat', async () => {
    const { advance, events, lines } = await loggedRig();
    expect(events()).toEqual(['opened at 09:00:00.000']);

    await steadyHeartbeat({ advance });
    await pro!.idle();

    expect(lines()).toHaveLength(1);
  });

  it('logs a later opening and a heartbeat gap with its start and length, and the gap still open when ProPresenter goes offline', async () => {
    const { advance, events, next, row } = await loggedRig();
    await steadyHeartbeat({ advance });
    advance(4500);
    await steadyHeartbeat({ advance });
    advance(6000);
    const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
    await pro!.stop();
    await offline;
    const before = ['opened at 09:00:00.000', 'no heartbeat for 4.5 s from 09:00:10.000', 'no heartbeat for 6 s from 09:00:24.500'];
    expect(events()).toEqual(before);

    await pro!.start();
    advance(POLL_MS);
    await row((row) => row.connection === 'online');
    await pro!.streaming();
    const down = next((snapshot) => proRow(snapshot)?.connection === 'offline');
    await pro!.stop();
    await down;

    expect(events()).toEqual([...before, `opened at 09:00:${(30.5 + POLL_MS / 1000).toFixed(3)}`]);
  });

  it('logs every gap of a slow heartbeat in at most one line per 5 minutes', async () => {
    const { advance, events, lines, next } = await loggedRig();
    await steadyHeartbeat({ advance });
    // 6 minutes of a heartbeat every 9 s.
    for (let beat = 0; beat < 40; beat += 1) {
      advance(9000);
      await pro!.heartbeat();
    }
    await pro!.idle();
    expect(lines()).toHaveLength(2);

    const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
    await pro!.stop();
    await offline;

    expect(lines()).toHaveLength(3);
    const starts = Array.from({ length: 40 }, (_, beat) => 10 + beat * 9).map((second) => `09:${String(Math.floor(second / 60)).padStart(2, '0')}:${String(second % 60).padStart(2, '0')}.000`);
    expect(events()).toEqual(['opened at 09:00:00.000', ...starts.map((start) => `no heartbeat for 9 s from ${start}`)]);
  });

  it("sends a cue's trigger while the stream is quiet", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clock, play, triggers } = await armedRig({ position: 8, playlist: OCTOBER_25.id });
    await pro!.streaming();
    pro!.loseHeartbeat();
    await reopenAfter(clock, 10_000, 2);

    await play(8, 16);

    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5)]);
  });

  it('shows offline when /version gets no answer within the timeout once the stream has sent nothing for 10 s', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { next, clock } = await streamRig();
    pro!.hang();

    const offline = next((snapshot) => proRow(snapshot)?.connection === 'offline');
    clock.advance(10_000);

    expect(proRow(await offline)).toMatchObject({ connection: 'offline', problems: [`ProPresenter could not be reached at 127.0.0.1:${pro!.port}: no answer within 1 s.`], state: [] });
    pro!.answer();
  });

  it('asks /version no more while the stream is open', async () => {
    const { clock } = await streamRig();
    const versions = () => pro!.requests.filter(({ path }) => path === '/version').length;
    const before = versions();

    clock.advance(POLL_MS * 3);
    await pro!.idle();

    expect(versions()).toBe(before);
  });

  it('stays online with no stream when the stream gets an HTTP answer, and asks for it again on the next poll', async () => {
    setPro(await startFakeProPresenter());
    pro!.answerStreams(404);
    const { row, clock, latest } = await proRig();
    await row((row) => row.connection === 'online');
    await pro!.idle();
    expect(streamRequests()).toHaveLength(1);
    expect(await latest()).toMatchObject({ connection: 'online', problems: [] });

    clock.advance(POLL_MS);
    await pro!.streaming();

    expect(streamRequests()).toHaveLength(2);
    expect(await latest()).toMatchObject({ connection: 'online', problems: [] });
  });

  it('shows a frame split over two writes once it is whole', async () => {
    const { row, latest } = await streamRig();
    const frame = JSON.stringify(slideFrame('Split slide', 'After it'));

    await pro!.sendRaw(frame.slice(0, 30));
    expect((await latest()).state).toEqual([]);
    await pro!.sendRaw(`${frame.slice(30)}\r\n\r\n`);

    expect((await row((row) => row.state.length > 0)).state).toEqual(['Current slide: Split slide', 'Next slide: After it']);
  });

  it('shows both frames of one write, in order', async () => {
    const { producer, row } = await streamRig();
    const start = producer.received.length;
    const first = ['Current slide: First slide', 'Next slide: Second slide'];
    const second = ['Current slide: Second slide', 'Next slide: Third slide'];

    await pro!.sendRaw(`${JSON.stringify(slideFrame('First slide', 'Second slide'))}\r\n\r\n${JSON.stringify(slideFrame('Second slide', 'Third slide'))}\r\n\r\n`);

    await row((row) => sameLines(row.state, second));
    const shown = producer.received.slice(start).map((snapshot) => proRow(snapshot)?.state ?? []);
    const firstAt = shown.findIndex((state) => sameLines(state, first));
    expect(firstAt).toBeGreaterThanOrEqual(0);
    expect(shown.findIndex((state) => sameLines(state, second))).toBeGreaterThan(firstAt);
  });

  it('skips a frame that is not JSON, and stays online and shows the next one', async () => {
    const { producer, row } = await streamRig();
    const start = producer.received.length;

    await pro!.sendRaw('{not json\r\n\r\n');
    await pro!.send(CHORUS);

    expect(await row((row) => sameLines(row.state, CHORUS_TEXT))).toMatchObject({ connection: 'online', problems: [] });
    expect(producer.received.slice(start).map((snapshot) => proRow(snapshot)?.connection)).not.toContain('offline');
  });

  it('shows a slide with no words as (no words), and the next slide without its invisible characters', async () => {
    const { row } = await streamRig();

    // The empty slide before the first Bridge 1.
    await pro!.send(291205);

    expect((await row((row) => row.state.length > 0)).state).toEqual([
      'Current slide: (no words)',
      'Next slide: There Is Freedom / Bridge 1 / slide 1 line 1 / There Is Freedom / Bridge 1 / slide 1 line 2',
    ]);
  });
});
