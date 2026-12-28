import { describe, expect, it } from 'vitest';
import { chartHeading } from '../src/shared/chart-heading.ts';

// The spec's heading rule: a chart line is a section heading when it holds one section word and an optional number, in
// any letter case.

describe('the chart heading rule', () => {
  it.each([
    ['Intro', { word: 'Intro' }],
    ['VERSE', { word: 'Verse' }],
    ['pre-chorus', { word: 'Pre-Chorus' }],
    ['Pre Chorus', { word: 'Pre Chorus' }],
    ['PRE  CHORUS 2', { word: 'Pre Chorus', number: 2 }],
    ['Chorus', { word: 'Chorus' }],
    ['bRiDgE', { word: 'Bridge' }],
    ['Refrain', { word: 'Refrain' }],
    ['TAG', { word: 'Tag' }],
    ['Interlude', { word: 'Interlude' }],
    ['INSTRUMENTAL', { word: 'Instrumental' }],
    ['turnaround', { word: 'Turnaround' }],
    ['Vamp', { word: 'Vamp' }],
    ['ENDING', { word: 'Ending' }],
    ['Breakdown', { word: 'Breakdown' }],
    ['OUTRO', { word: 'Outro' }],
    ['VERSE 1', { word: 'Verse', number: 1 }],
    ['  Bridge 3  ', { word: 'Bridge', number: 3 }],
    ['Verse  12', { word: 'Verse', number: 12 }],
  ])('reads %j as a heading', (line, heading) => {
    expect(chartHeading(line)).toEqual(heading);
  });

  it.each(['Prechorus', 'Post Chorus', 'Solo', 'Count Off', 'Pad', 'Pad Out', 'Pre Chorus 1 2', 'Chorus 2a', 'Verse 1 2', ' ', '', 'The chorus of the saints', '[G]Chorus', 'Chorus:', 'Verse1', '1 Verse'])(
    'reads %j as no heading',
    (line) => {
      expect(chartHeading(line)).toBeUndefined();
    },
  );
});
