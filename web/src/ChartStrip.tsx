import type { Ref } from 'react';
import type { JumpTarget, Loop, NowPlaying, SetList } from '../../src/shared/snapshot.ts';
import { chartStrip, morePasses } from './chart-strip.ts';

// The chart view's strip (chartStrip in chart-strip.ts), pinned to the top of the screen over the
// blocks.
export function ChartStrip({
  set,
  now,
  jump,
  jumpBars,
  countIn,
  loop,
  ref,
}: {
  set: SetList;
  now: NowPlaying | null;
  jump: JumpTarget | null;
  jumpBars?: number;
  countIn: boolean;
  loop: Loop | null;
  ref?: Ref<HTMLElement>;
}) {
  const strip = chartStrip(set, now, jump, countIn, loop, jumpBars);
  if (!strip) return null;
  return (
    <section ref={ref} className="chart-strip" aria-label="Next section">
      {strip.kind === 'loop' && <span className="chart-strip-loop">{strip.left === undefined ? 'Loop' : `Loop, ${morePasses(strip.left)}`}</span>}
      {strip.kind === 'last' && <span className="chart-strip-section">Last section</span>}
      {strip.kind === 'next' && (
        <>
          <span className="label">Next</span>
          {strip.song !== null && <span className="chart-strip-song">{strip.song}</span>}
          <span className="chart-strip-section">{strip.section}</span>
          {strip.bars !== null && <span className="chart-strip-bars">{strip.bars === 1 ? 'in 1 bar' : `in ${strip.bars} bars`}</span>}
        </>
      )}
    </section>
  );
}
