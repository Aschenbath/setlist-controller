import type { CuePoint } from '../src/fake-live/fake-live.ts';
import { manualClock } from '../src/server/clock.ts';
import { startPlaybackController, type ControllerOutput } from '../src/server/playback-controller.ts';

// The playback controller on its own, for an order of Live's reports the fake Live does not send: a test
// feeds each report itself, between the presses it chooses. `sent` holds the transport messages for
// Live, in order. A test that reads another output, or an output in another form, gives its own in
// `outputs`. `onChange` is called while the set is fed, before this returns.
export function startController(cuePoints: CuePoint[], outputs: Partial<ControllerOutput> = {}) {
  const sent: string[] = [];
  const ignore = () => {};
  const clock = manualClock();
  const controller = startPlaybackController(
    {
      onChange: ignore,
      jump: (cue) => sent.push(`jump ${cue}`),
      continuePlaying: () => sent.push('continue'),
      startPlaying: () => sent.push('start'),
      stopPlaying: () => sent.push('stop'),
      setSongTime: (beats) => sent.push(`set time ${beats}`),
      loopOn: ignore,
      loopOff: ignore,
      setMetronome: ignore,
      requestCuePoints: ignore,
      renameCuePoint: ignore,
      fadeOut: ignore,
      fadeIn: ignore,
      countOff: ignore,
      fireCue: ignore,
      stopCue: ignore,
      requestClipNames: ignore,
      muteGuide: ignore,
      ...outputs,
    },
    clock,
  );
  controller.fromLive({ kind: 'connection', connected: true });
  controller.fromLive({ kind: 'cue-points', cuePoints });
  return { controller, sent, clock };
}
