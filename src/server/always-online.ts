import type { Target, TargetReport } from './target.ts';

export type AlwaysOnlineTarget = Target & {
  // What the check reads changed, so the check runs again. Nothing before the target starts.
  changed(): void;
};

// A target that is a pre-service check alone, such as the Charts and Playback Mac rows: always online,
// since the server reads what it checks itself, with no cue to act on and no button.
export function alwaysOnlineTarget(row: Pick<Target, 'name' | 'label' | 'check'>): AlwaysOnlineTarget {
  let report: TargetReport | null = null;
  return {
    ...row,
    pausesOnFade: false,
    actsOn: false,
    buttons: [],
    start(given) {
      report = given;
      given.status('online');
    },
    stop: async () => {},
    cue: () => {},
    runButton: () => {},
    changed: () => report?.fileChanged(),
  };
}
