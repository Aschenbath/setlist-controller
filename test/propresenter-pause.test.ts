import { describe, expect, it, vi } from 'vitest';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import { ANCIENT_GATES, ANCIENT_GATES_CUE_POINTS, arm, armedRig, BUTTON_FRAME_MS, checkedAgainstRead, CHORUS, CHORUS_TEXT, CLEAR, closeAfterEach, COLD_BUTTON_FRAME_MS, COUNTDOWN, JUMP, LOOP, NEXT, NOTHING_TO_MOVE, NOVEMBER_8_CUE_POINTS, OCTOBER_25, PAST_WINDOW_MS, playedInto, press, PRESSED_VERSE_3, pressSending, PREVIOUS, pro, proRig, proRow, rig, slidesRig, THERE_IS_FREEDOM, trigger, VERSE_3_TEXT } from './propresenter-harness.ts';

// The ProPresenter target (test/propresenter-harness.ts): the pause by hand.

closeAfterEach();

// The pause by hand. Each test replays a recorded command and its status/slide frame with the gap
// the recording put between the command's answer and the frame (commands.json and
// stream-status-updates.json), by moving the adapter's clock between them. The fake answers every
// command at once, so its answer comes at the clock's time when it was sent.
const PRESSED_CHORUS = 438140;
// A slide with no words (as Intro, Turnaround and Ending are), and Verse 1 slide 2, each as a frame
// the recording holds; here each stands for a press by hand.
const PRESSED_BLANK = 291205;
const PRESSED_VERSE_1_SLIDE_2 = 224869;
// Verse 1 slide 1 and Verse 2 slide 1, as frames the recording holds.
const VERSE_1_SLIDE_1 = 408155;
const VERSE_2_SLIDE_1 = 227323;
// Cold, a next-type command's frame came past the window (commands.json): the uuid next's, from
// Verse 1 slide 2 into Verse 2 slide 1, 1010 ms after its answer, and the global next's 1122 ms after.
const COLD_NEXT_FRAME_MS = 1010;
// Cue points that trigger There Is Freedom's Verse 1 at 16.
const VERSE_1_CUE_POINTS: CuePoint[] = [
  { name: '1 - Intro (There Is Freedom)', time: 0 },
  { name: '1 - Verse 1', time: 16 },
  { name: '1 - End', time: 32 },
];

describe('the pause by hand', () => {
  it('pauses ProPresenter on the recorded press of a Chorus slide by hand, shown as paused by hand, and triggers nothing until the producer arms it', async () => {
    const { producer, play, lead, row, clock, triggers } = await playedInto(16, 5);

    clock.advance(PAST_WINDOW_MS);
    await pro!.send(PRESSED_CHORUS);
    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });

    // Into the chorus, paused.
    await play(16, 32);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5)]);

    producer.send({ kind: 'arm', target: 'propresenter' });
    expect(await row((row) => row.arm === 'armed')).toMatchObject({ arm: 'armed', pause: null });
    // The bar line after 32 is 36, so Live lands on the pre chorus, 16, and plays on a beat.
    await lead({ kind: 'jump', song: 1, section: 1 }, (snapshot) => snapshot.jump?.section === 1);
    await vi.waitFor(() => expect(rig!.received(JUMP)).toHaveLength(1), { interval: 5 });
    await play(5, 17);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 5), trigger(THERE_IS_FREEDOM, 5)]);
  });

  it("stays armed through the server's own slide change inside the triggered Chorus long after its trigger, and pauses on its first slide pressed by hand after it", async () => {
    const { play, row, latest, clock, triggers } = await playedInto(32, 6);

    // The Chorus's 4 slides over its 4 bars: slide 2 a bar in, seconds after the trigger, and its
    // frame past the window.
    clock.advance(5000);
    await play(4, 36);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 6), trigger(THERE_IS_FREEDOM, 7)]);
    clock.advance(PAST_WINDOW_MS);
    await pro!.send(264050);
    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Chorus / slide 2'), expect.any(String)] });

    // Chorus slide 1, another slide of the same group, as a Go To Next timer or a press would bring it.
    clock.advance(2000);
    await pro!.send(CHORUS);
    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it("pauses on a press by hand of the triggered Verse 2's first slide after Next slide brings its second, since the slide showing is the one expected", async () => {
    const verse: CuePoint[] = [
      { name: '1 - Intro (There Is Freedom)', time: 0 },
      { name: '1 - Verse 2', time: 16 },
      { name: '1 - End', time: 32 },
    ];
    const { producer, row, latest, clock } = await playedInto(16, 3, verse);
    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'next');
    clock.advance(364);
    await pro!.send(PRESSED_VERSE_1_SLIDE_2);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null });

    // Verse 2 slide 1, inside the triggered group, seconds later.
    clock.advance(5000);
    await pro!.send(227323);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  // After the producer's Next slide brings Verse 1 slide 2, that slide alone is expected: a press by
  // hand of a slide with no words, or back onto the Chorus slide the trigger brought, pauses.
  it.each([
    { pressed: 'a slide with no words', frame: PRESSED_BLANK },
    { pressed: "the triggered Chorus's first slide", frame: CHORUS },
  ])("pauses on a press by hand of $pressed after the producer's Next slide brings a verse slide", async ({ frame }) => {
    const { producer, row, clock } = await playedInto(32, 6);
    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'next');
    clock.advance(364);
    await pro!.send(PRESSED_VERSE_1_SLIDE_2);
    expect(await row((row) => row.state.some((line) => line.includes('Verse 1 / slide 2')))).toMatchObject({ arm: 'armed', pause: null });

    clock.advance(5000);
    await pro!.send(frame);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it("stays armed through the Chorus's first slide long after Previous slide brought a slide with no words, which leaves that slide expected", async () => {
    const { producer, latest, clock } = await playedInto(32, 6);
    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'previous');
    clock.advance(337);
    await pro!.send(PRESSED_BLANK);

    // Chorus slide 1, the slide the trigger brought, again.
    clock.advance(5000);
    await pro!.send(CHORUS);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: CHORUS_TEXT });
  });

  it("never pauses on the row's own buttons, each with its recorded frame the recorded gap after its answer", async () => {
    // The Chorus trigger, whose frame never comes, and long enough after it that its window is over.
    const { producer, latest, clock } = await playedInto(32, 6);
    clock.advance(PAST_WINDOW_MS);

    // Previous slide, then +337 ms a slide with no words, in no group of the Chorus.
    await press(producer, 'previous');
    clock.advance(337);
    await pro!.send(291205);
    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: ['Current slide: (no words)', expect.any(String)] });

    // Next slide, then +364 ms Chorus slide 2.
    await press(producer, 'next');
    clock.advance(364);
    await pro!.send(264050);
    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Chorus / slide 2'), expect.any(String)] });

    // Clear slide, then +200 ms the clear.
    await press(producer, 'clear');
    clock.advance(200);
    await pro!.send(158330);
    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [] });
    expect(pro!.slideCommands()).toEqual([PREVIOUS, NEXT, CLEAR]);
  });

  // Each button expects the slide it moves to, by the slide showing when it is pressed, so its frame
  // into another group is its own even when a cold ProPresenter brings it past the window.
  it("never pauses on Next slide's frame into the next group, late past the window as the cold uuid next's came", async () => {
    const verse: CuePoint[] = [
      { name: '1 - Intro (There Is Freedom)', time: 0 },
      { name: '1 - Verse 1', time: 16 },
      { name: '1 - End', time: 32 },
    ];
    const { producer, play, latest, clock, triggers } = await playedInto(16, 1, verse);
    clock.advance(358);
    await pro!.send(VERSE_1_SLIDE_1);
    // Verse 1 slide 2, the group's last, which the server sends 2 bars into the 4-bar Verse 1; its next
    // slide is Verse 2's first.
    clock.advance(5000);
    await play(8, 24);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 1), trigger(THERE_IS_FREEDOM, 2)]);
    clock.advance(358);
    await pro!.send(PRESSED_VERSE_1_SLIDE_2);

    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'next');
    clock.advance(COLD_NEXT_FRAME_MS);
    await pro!.send(VERSE_2_SLIDE_1);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 2 / slide 1'), expect.any(String)] });
  });

  // A producer who sees nothing from a cold Next presses it again, so each press expects the slide
  // after the one the press before it expects.
  it("never pauses on two Next slides pressed before any frame, the second's frame crossing into the next group, late past the window", async () => {
    const { producer, latest, clock } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
    clock.advance(358);
    await pro!.send(VERSE_1_SLIDE_1);

    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'next');
    clock.advance(300);
    await press(producer, 'next');
    clock.advance(COLD_NEXT_FRAME_MS);
    await pro!.send(PRESSED_VERSE_1_SLIDE_2);
    clock.advance(200);
    await pro!.send(VERSE_2_SLIDE_1);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 2 / slide 1'), expect.any(String)] });
  });

  // The recorded cold active next moved ProPresenter with no frame for 8.2 s, so a producer who sees
  // the row stay stale presses Next again after the first press's expectation has run out.
  it("never pauses on a second Next slide pressed after a first that moved ProPresenter but brought no frame, the second's frame crossing into the next group", async () => {
    const { producer, latest, clock } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
    clock.advance(358);
    await pro!.send(VERSE_1_SLIDE_1);

    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'next');
    clock.advance(4000);
    await press(producer, 'next');
    clock.advance(COLD_NEXT_FRAME_MS);
    await pro!.send(VERSE_2_SLIDE_1);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 2 / slide 1'), expect.any(String)] });
  });

  it('moves a Next slide from the last frame, not from an earlier press whose frame showed another slide', async () => {
    const { producer, latest, clock } = await playedInto(32, 6);
    clock.advance(358);
    await pro!.send(CHORUS);

    // Next from Chorus slide 1 expects Chorus slide 2, but its frame, inside the window, shows Verse 1
    // slide 2, whose next is Verse 2 slide 1.
    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'next');
    clock.advance(364);
    await pro!.send(PRESSED_VERSE_1_SLIDE_2);
    await press(producer, 'next');
    clock.advance(COLD_BUTTON_FRAME_MS);
    await pro!.send(VERSE_2_SLIDE_1);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 2 / slide 1'), expect.any(String)] });
  });

  it("never pauses on Previous slide's frame into the group before, late past the window", async () => {
    const bridge: CuePoint[] = [
      { name: '1 - Chorus (There Is Freedom)', time: 0 },
      { name: '1 - Bridge 1', time: 16 },
      { name: '1 - End', time: 32 },
    ];
    const { producer, latest, clock } = await playedInto(16, 20, bridge);
    clock.advance(1738);
    await pro!.send(137983);

    // Previous from Bridge 1 slide 1 brings Verse 4's last slide, which has no words, as recorded.
    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'previous');
    clock.advance(COLD_BUTTON_FRAME_MS);
    await pro!.send(PRESSED_BLANK);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: ['Current slide: (no words)', expect.any(String)] });
  });

  // The cold commands took up to 7.8 s at home, long enough for a press by hand, so a command still out
  // covers only the slides it may bring, and the window starts at its answer (setlist-controller#266,
  // L96).
  it('pauses on a press by hand while a slow button is out, onto a slide it cannot bring', async () => {
    const { producer, row, clock } = await armedRig({ position: 8 });
    await pro!.streaming();
    pro!.hang();
    producer.send({ kind: 'run-button', target: 'propresenter', button: 'next' });
    await vi.waitFor(() => expect(pro!.slideCommands()).toHaveLength(1), { interval: 5 });
    clock.advance(5000);
    await pro!.send(CHORUS);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
    pro!.answer();
  });

  it('never pauses on a slide change just after a slow button is answered with a 2xx', async () => {
    const { producer, latest, clock } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
    clock.advance(358);
    await pro!.sendSlide(THERE_IS_FREEDOM, 1);
    clock.advance(PAST_WINDOW_MS);
    pro!.hang();
    producer.send({ kind: 'run-button', target: 'propresenter', button: 'next' });
    await vi.waitFor(() => expect(pro!.slideCommands()).toHaveLength(1), { interval: 5 });
    clock.advance(5000);

    pro!.answer();
    await pro!.idle();
    clock.advance(364);
    await pro!.send(PRESSED_VERSE_3);

    expect(await latest()).toMatchObject({ connection: 'online', arm: 'armed', pause: null, state: VERSE_3_TEXT });
  });

  // A button that brings no frame, as the recorded global previous and uuid previous did, expects its
  // slide only for a bounded time after its answer, and not at all after an answer that moved nothing.
  it('pauses on a press by hand long after a Previous slide that brought no frame, onto a slide the Previous expected', async () => {
    const { producer, row, clock } = await playedInto(32, 6);
    clock.advance(358);
    await pro!.send(CHORUS);

    // Previous from Chorus slide 1 expects, among others, the Verse slide 2 text Verses 1 to 4 share.
    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'previous');
    clock.advance(5000);
    await pro!.send(PRESSED_VERSE_1_SLIDE_2);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it('pauses on a press by hand onto the slide a Next slide expected, when ProPresenter answered that Next with nothing to move', async () => {
    const { producer, row, clock } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
    clock.advance(358);
    await pro!.send(VERSE_1_SLIDE_1);
    clock.advance(5000);
    await pro!.send(PRESSED_VERSE_1_SLIDE_2);

    // Next expected Verse 2 slide 1, but ProPresenter answers 404 and moves nothing, and refuses the
    // press's crossing into Holy Forever, the next item, with a 404 too.
    clock.advance(PAST_WINDOW_MS);
    pro!.lastSlide();
    pro!.answerTriggers(404);
    await pressSending(producer, 'next', 2);
    await row((row) => row.state.includes(NOTHING_TO_MOVE.next));
    clock.advance(PAST_WINDOW_MS);
    await pro!.send(VERSE_2_SLIDE_1);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it("stays armed through the index trigger's own frame past the window, and pauses on a press by hand of a slide in another group", async () => {
    const { play, row, latest, clock, triggers } = await slidesRig(8, { cuePoints: ANCIENT_GATES_CUE_POINTS });
    await pro!.streaming();
    await play(8, 16);
    expect(await triggers()).toEqual([trigger(ANCIENT_GATES, 1)]);

    // Verse 1 slide 1, the slide the trigger brings, past the window.
    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(ANCIENT_GATES, 1);
    expect(await latest()).toMatchObject({
      arm: 'armed',
      pause: null,
      state: [
        'Current slide: Ancient Gates / Verse 1 / slide 1 line 1 / Ancient Gates / Verse 1 / slide 1 line 2',
        'Next slide: Ancient Gates / Verse 1 / slide 2 line 1 / Ancient Gates / Verse 1 / slide 2 line 2',
      ],
    });

    // Chorus 1 slide 1, pressed by hand.
    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(ANCIENT_GATES, 5);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it("never pauses on the server's own clear or on the recorded clear's frames, blanks the slide text at its answer, and pauses on a slide pressed by hand after it", async () => {
    const { play, row, next, latest, clock, sent } = await slidesRig(12, { cuePoints: NOVEMBER_8_CUE_POINTS });
    await pro!.streaming();
    await play(4, 16);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1)]);
    clock.advance(358);
    await pro!.sendSlide(ANCIENT_GATES, 1);
    await row((row) => row.state.length > 0);

    // Into the Turnaround, long after: the fake answers the clear 204 and sends no frame, and the row
    // drops the slide text at once.
    clock.advance(PAST_WINDOW_MS);
    const blank = next((snapshot) => proRow(snapshot)?.state.length === 0);
    await play(8, 24);
    expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1), CLEAR]);
    expect(proRow(await blank)).toMatchObject({ connection: 'online', arm: 'armed', pause: null, state: [] });

    // The recorded clear's status/slide, with no current slide, and its presentation/current, with no
    // presentation, each past the window.
    clock.advance(PAST_WINDOW_MS);
    await pro!.send(158330);
    clock.advance(PAST_WINDOW_MS);
    await pro!.send(158238);
    expect(await latest()).toMatchObject({ connection: 'online', arm: 'armed', pause: null, state: [] });

    // The clear expects no slide, so Verse 1 slide 1 showing past the window is a press by hand.
    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(ANCIENT_GATES, 1);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it('leaves no window open after a trigger that brings no frame, as the recorded Pre Chorus trigger did, so a press by hand long after pauses', async () => {
    const { row, latest, clock } = await playedInto(16, 5);
    clock.advance(8000);
    await pro!.heartbeat();
    clock.advance(8000);
    await pro!.heartbeat();
    expect(await latest()).toMatchObject({ connection: 'online', arm: 'armed', pause: null });

    await pro!.send(PRESSED_VERSE_1_SLIDE_2);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it("keeps Verse 3's slide text when the Interlude's clear is answered after Verse 3's cue was handed", async () => {
    // There Is Freedom has no Interlude group, so its Interlude clears; Verse 3 triggers slide 11.
    const interlude: CuePoint[] = [
      { name: '1 - Verse 1 (There Is Freedom)', time: 0 },
      { name: '1 - Chorus', time: 16 },
      { name: '1 - Interlude', time: 32 },
      { name: '1 - Verse 3', time: 40 },
      { name: '1 - End', time: 56 },
    ];
    const { play, latest, sent } = await armedRig({ position: 24, playlist: OCTOBER_25.id, cuePoints: interlude });
    await pro!.streaming();

    // The Interlude's clear is held, and Verse 3's cue is handed while it is out, so its trigger waits
    // for the clear's answer. Verse 3's slide shows first.
    const cues = () => pro!.requests.map(({ path }) => path).filter((path) => path === CLEAR || path === trigger(THERE_IS_FREEDOM, 11));
    pro!.hang();
    await play(8, 32);
    await vi.waitFor(() => expect(cues()).toEqual([CLEAR]), { interval: 5 });
    await play(8, 40);
    await pro!.sendSlide(THERE_IS_FREEDOM, 11);
    expect((await latest()).state.length).toBeGreaterThan(0);
    expect(cues()).toEqual([CLEAR]);

    // The clear's 204 comes back after Verse 3's cue was handed: it is no longer the latest command.
    pro!.answer();
    await vi.waitFor(async () => expect(await sent()).toEqual([CLEAR, trigger(THERE_IS_FREEDOM, 11)]), { interval: 5 });

    expect((await latest()).state.length).toBeGreaterThan(0);
  });

  // The edge cases of setlist-controller#266, each a press by hand that did not pause or the server's
  // own change that did.
  describe('after Arm', () => {
    // L97: Arm hands the screen back to the server, so the slide the operator pressed is no longer the
    // one it expects. Verse 4 slide 2 holds the text of Verse 1 slide 2.
    it('pauses on a press by hand after Arm onto another slide with the text of the slide the operator pressed before it', async () => {
      const { producer, next, clock } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
      clock.advance(358);
      await pro!.sendSlide(THERE_IS_FREEDOM, 1);

      // Verse 1 slide 2, pressed by hand.
      const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(THERE_IS_FREEDOM, 2);
      await paused;
      await arm({ producer, next });

      // Verse 4 slide 2, the same text on another slide, pressed by hand.
      const pausedAgain = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(THERE_IS_FREEDOM, 14);

      expect(proRow(await pausedAgain)).toMatchObject({ arm: 'paused', pause: 'by-hand' });
    });

    // The real stream repeats a slide, with its UUID, as it repeated Verse 2 slide 1 at t 227323,
    // 243448 and 248770, so a repeat of the slide the operator pressed is no new press.
    it('stays armed after Arm through the recorded repeats of the slide the operator pressed', async () => {
      const { producer, next, latest, clock } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
      const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      clock.advance(PAST_WINDOW_MS);
      await pro!.send(VERSE_2_SLIDE_1);
      await paused;
      await arm({ producer, next });

      clock.advance(PAST_WINDOW_MS);
      await pro!.send(243448);
      clock.advance(PAST_WINDOW_MS);
      await pro!.send(248770);

      expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 2 / slide 1'), expect.any(String)] });
    });

    // L101: the 8 November playlist opens with the pre-service Loop, 14 slides with no words that
    // advance on timers by design, and the Countdown, one more.
    it("stays armed through the pre-service Loop's timers before the first cue, and again after Arm, but pauses on a slide with words pressed by hand", async () => {
      const { producer, next, latest, clock } = await slidesRig(0, { cuePoints: NOVEMBER_8_CUE_POINTS });
      await pro!.streaming();

      for (let index = 0; index < 14; index += 1) {
        clock.advance(BUTTON_FRAME_MS + PAST_WINDOW_MS);
        await pro!.sendSlide(LOOP, index);
      }
      clock.advance(BUTTON_FRAME_MS + PAST_WINDOW_MS);
      await pro!.sendSlide(COUNTDOWN, 0);
      expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: ['Current slide: (no words)'] });

      // Ancient Gates' Verse 1 slide 1, pressed by hand.
      const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(ANCIENT_GATES, 1);
      expect(proRow(await paused)).toMatchObject({ arm: 'paused', pause: 'by-hand' });

      // Armed again, before any cue: the Loop's next slide on its timer.
      await arm({ producer, next });
      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(LOOP, 0);

      expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: ['Current slide: (no words)', 'Next slide: (no words)'] });
    });

    it('pauses on a slide with no words pressed by hand after Arm once ProPresenter has taken a cue since', async () => {
      const { producer, play, next, clock, sent } = await slidesRig(12, { cuePoints: NOVEMBER_8_CUE_POINTS });
      await pro!.streaming();
      const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(ANCIENT_GATES, 1);
      await paused;
      await arm({ producer, next });
      await play(4, 16);
      expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1)]);

      // The Loop's first slide, pressed by hand.
      const pausedAgain = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(LOOP, 0);

      expect(proRow(await pausedAgain)).toMatchObject({ arm: 'paused', pause: 'by-hand' });
    });

    // The operator goes back to the pre-service loop after the set, and the producer arms ProPresenter
    // for the next service: until it takes a cue again, the loop's timers are not presses by hand.
    it("stays armed through the Loop's timers after Arm, when ProPresenter took a cue before the pause", async () => {
      const { producer, play, next, latest, clock, sent } = await slidesRig(12, { cuePoints: NOVEMBER_8_CUE_POINTS });
      await pro!.streaming();
      await play(4, 16);
      expect(await sent()).toEqual([trigger(ANCIENT_GATES, 1)]);
      const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(LOOP, 0);
      await paused;
      await arm({ producer, next });

      clock.advance(BUTTON_FRAME_MS + PAST_WINDOW_MS);
      await pro!.sendSlide(LOOP, 1);

      expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: ['Current slide: (no words)', 'Next slide: (no words)'] });
    });
  });

  // L98: a trigger ProPresenter refuses moved nothing, so its slide is not on the screen.
  it('pauses on a press by hand onto the slide of a trigger ProPresenter refused', async () => {
    const { play, row, clock, triggers } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
    clock.advance(358);
    await pro!.sendSlide(THERE_IS_FREEDOM, 1);
    // Verse 1 slide 2, 2 bars in, refused.
    clock.advance(5000);
    pro!.answerTriggers(404);
    await play(8, 24);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 1), trigger(THERE_IS_FREEDOM, 2)]);
    await row((row) => row.state.some((line) => line.startsWith('Trigger refused for There Is Freedom')));

    clock.advance(PAST_WINDOW_MS);
    await pro!.sendSlide(THERE_IS_FREEDOM, 2);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  it('pauses on a press by hand just after a trigger ProPresenter refused, as its answer opens no window', async () => {
    const { play, row, clock, triggers } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
    clock.advance(358);
    await pro!.sendSlide(THERE_IS_FREEDOM, 1);
    clock.advance(5000);
    pro!.answerTriggers(404);
    await play(8, 24);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 1), trigger(THERE_IS_FREEDOM, 2)]);
    await row((row) => row.state.some((line) => line.startsWith('Trigger refused for There Is Freedom')));

    // Verse 3 slide 1, 300 ms after the refusal.
    clock.advance(300);
    await pro!.sendSlide(THERE_IS_FREEDOM, 11);

    expect(await row((row) => row.arm === 'paused')).toMatchObject({ arm: 'paused', pause: 'by-hand' });
  });

  // L96: a cold trigger was out up to 7.8 s at home, long enough for a press by hand.
  describe('while a trigger is out', () => {
    // A rig with Verse 1 slide 1 triggered and shown, then Verse 1 slide 2's trigger out, held with no
    // answer, long after.
    async function triggerOut() {
      const started = await playedInto(16, 1, VERSE_1_CUE_POINTS);
      started.clock.advance(358);
      await pro!.sendSlide(THERE_IS_FREEDOM, 1);
      started.clock.advance(PAST_WINDOW_MS);
      pro!.hang();
      await started.play(8, 24);
      await vi.waitFor(() => expect(pro!.triggers()).toEqual([trigger(THERE_IS_FREEDOM, 1), trigger(THERE_IS_FREEDOM, 2)]), { interval: 5 });
      started.clock.advance(5000);
      return started;
    }

    // A press by hand while the trigger is out pauses, and Arm then expects no slide, so only the
    // trigger's own slide, kept while it is out, covers its late frame, and only the repeat covers that
    // frame's repeat once the trigger's slide is no longer its own.
    it("never pauses on the trigger's own slide before it is answered, after a press by hand and Arm while it is out, nor on its repeat after", async () => {
      const { producer, next, latest, clock } = await triggerOut();

      const paused = next((snapshot) => proRow(snapshot)?.arm === 'paused');
      await pro!.sendSlide(THERE_IS_FREEDOM, 11);
      expect(proRow(await paused)).toMatchObject({ arm: 'paused', pause: 'by-hand' });
      await arm({ producer, next });

      clock.advance(PAST_WINDOW_MS);
      await pro!.sendSlide(THERE_IS_FREEDOM, 2);
      expect(await latest()).toMatchObject({ arm: 'armed', pause: null });
      pro!.answer();
      await pro!.idle();
      clock.advance(BUTTON_FRAME_MS + PAST_WINDOW_MS);
      await pro!.sendSlide(THERE_IS_FREEDOM, 2);

      expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 1 / slide 2'), expect.any(String)] });
    });

    // L120 with the stream repeating the slide before while the trigger is out, as it repeated a slide
    // with one UUID 16.1 s and 5.3 s apart: the repeat is no frame of the trigger's, so the trigger's
    // 2xx with no frame still puts the place on its slide.
    it("never pauses on Next slide's late frame after the trigger is accepted with no frame, when the slide before repeated while it was out", async () => {
      const { producer, latest, clock } = await triggerOut();

      await pro!.sendSlide(THERE_IS_FREEDOM, 1);
      expect(await latest()).toMatchObject({ arm: 'armed', pause: null });
      pro!.answer();
      await pro!.idle();
      clock.advance(PAST_WINDOW_MS);
      await press(producer, 'next');
      clock.advance(COLD_NEXT_FRAME_MS);
      await pro!.sendSlide(THERE_IS_FREEDOM, 3);

      expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 2 / slide 1'), expect.any(String)] });
    });
  });

  // L120: an index trigger of the slide already showing brought no frame, and some cold triggers none
  // (2026-11-02), so after an accepted trigger the adapter is on its slide, frame or not.
  it("never pauses on Next slide's late frame after a trigger ProPresenter accepted with no frame, moving on from the trigger's slide", async () => {
    const { producer, play, latest, clock, triggers } = await playedInto(16, 1, VERSE_1_CUE_POINTS);
    clock.advance(358);
    await pro!.sendSlide(THERE_IS_FREEDOM, 1);
    // Verse 1 slide 2, accepted, with no frame.
    clock.advance(5000);
    await play(8, 24);
    expect(await triggers()).toEqual([trigger(THERE_IS_FREEDOM, 1), trigger(THERE_IS_FREEDOM, 2)]);

    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'next');
    clock.advance(COLD_NEXT_FRAME_MS);
    await pro!.sendSlide(THERE_IS_FREEDOM, 3);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 2 / slide 1'), expect.any(String)] });
  });

  // L121: before the first cue no presentation has been triggered, so Previous slide takes the slide
  // before from the presentations of the picked playlist.
  it("never pauses on Previous slide's late frame after Arm, before any cue, from a song slide shown while disarmed", async () => {
    const { producer, row, latest, clock } = await proRig({ cuePoints: VERSE_1_CUE_POINTS });
    await row((row) => row.connection === 'online' && (row.pick?.options.length ?? 0) > 0);
    producer.send({ kind: 'pick', target: 'propresenter', choice: OCTOBER_25.id });
    await row((row) => row.pick?.picked?.id === OCTOBER_25.id && checkedAgainstRead(row));
    await pro!.idle();
    await pro!.streaming();
    // Verse 2 slide 1, put up while disarmed.
    await pro!.sendSlide(THERE_IS_FREEDOM, 3);
    producer.send({ kind: 'arm', target: 'propresenter' });
    await row((row) => row.arm === 'armed');

    clock.advance(PAST_WINDOW_MS);
    await press(producer, 'previous');
    expect(pro!.showing()).toEqual({ uuid: THERE_IS_FREEDOM, index: 2 });
    clock.advance(COLD_BUTTON_FRAME_MS);
    await pro!.sendSlide(THERE_IS_FREEDOM, 2);

    expect(await latest()).toMatchObject({ arm: 'armed', pause: null, state: [expect.stringContaining('Verse 1 / slide 2'), expect.any(String)] });
  });
});
