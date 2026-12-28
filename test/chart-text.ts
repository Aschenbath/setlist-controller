import { parseChart } from '../src/shared/chart.ts';

// What the chart tests read and type.

// Every chord in the chart, in the order typed, a chunk with no chord left out.
export function chords(text: string, keys?: Parameters<typeof parseChart>[1]): string[] {
  return parseChart(text, keys)
    .sections.flatMap(({ lines }) => lines)
    .flatMap((line) => (line.kind === 'lyrics' ? line.chunks.flatMap(({ chord }) => (chord === null ? [] : [chord])) : []));
}

// A chart of one verse, a chord on each word.
export function verse(...typed: string[]): string {
  return `VERSE\n${typed.map((chord, index) => `[${chord}]word${index} `).join('')}`;
}
