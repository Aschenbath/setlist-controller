import { barLines, barStartAt, nearestBarLine, songBeatsPerBar } from '../../../../src/shared/bar-grid.ts';
import { meterForSong, parseSetManifest } from '../../../../src/shared/set-manifest.ts';

const set = {
  songs: [
    {
      number: 1,
      title: 'Overflow Song',
      sections: [{ name: 'Intro', time: 0, end: 16, cue: 0 }],
      end: 16,
      endCue: 1,
    },
  ],
  warnings: [],
};

const manifestJson = JSON.stringify({
  songs: [{ title: 'Overflow Song', stemsKey: 'G', meter: `1/${'9'.repeat(309)}` }],
});

const parsed = parseSetManifest(manifestJson);
if (!('manifest' in parsed)) throw new Error(`unexpected manifest rejection: ${parsed.problem}`);

const meter = meterForSong(parsed.manifest.songs, 'Overflow Song');
const songMeters = meter === null ? {} : { 1: meter };
const bpb = songBeatsPerBar(songMeters, 1);

let failed = false;
console.log('meterForSong:', meter, 'songBeatsPerBar:', bpb);

if (bpb !== 4) {
  console.error(`FAIL: expected fallback 4 beats/bar, got ${bpb}`);
  failed = true;
}

try {
  const lines = barLines(set, songMeters);
  console.log('barLines:', JSON.stringify(lines));
} catch (error) {
  console.error(`FAIL: barLines threw ${(error instanceof Error ? `${error.name}: ${error.message}` : String(error))}`);
  failed = true;
}

const nearest = nearestBarLine(set, songMeters, 4);
const start = barStartAt(set, songMeters, 4);
console.log('nearestBarLine:', nearest);
console.log('barStartAt:', start);

if (!nearest || !Number.isFinite(nearest.beat) || !Number.isFinite(nearest.bar)) {
  console.error('FAIL: nearestBarLine returned non-finite beat or bar');
  failed = true;
}
if (!start || !Number.isFinite(start.beat) || !Number.isFinite(start.bar)) {
  console.error('FAIL: barStartAt returned non-finite beat or bar');
  failed = true;
}

process.exit(failed ? 1 : 0);
