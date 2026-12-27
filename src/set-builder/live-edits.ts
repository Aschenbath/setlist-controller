import { readFlags, withFlags } from '../shared/locator-flags.ts';
import { itemsNamed } from '../shared/occurrence.ts';
import { byTime, child, childElements, replaceListItems, setValue, valueOf, type AlsDocument, type Element } from './als.ts';
import { PAD_TRACK } from './template.ts';
import { findEnding, type PlacedSong } from './timeline.ts';
import { numbered } from './write-set.ts';

// Keeps the rehearsal work saved in an existing Live set (.als) when `build-set edit` re-materializes the set:
// 1. Every untouched song's locators, exactly as the old set has them, renamed and added ones included: only the leading
//    song number and the time change. The song before the edited position takes its End region from the new build.
// 2. Track mixer volumes (DeviceChain -> Mixer -> Volume -> Manual) across every track and MainTrack.
// 3. Per-song clip gain (AudioClip -> SampleVolume) on untouched songs.
// Nothing here reads meaning out of a locator name beyond its song number and the builder's own End and Pad Out sections.

export type LiveEdits = {
  // Track mixer Manual volumes keyed by `${track.name}:${Id}`.
  trackVolumesById: Map<string, string>;
  // Fallback track mixer Manual volumes keyed by `${track.name}:${EffectiveName}:${TrackGroupId}`.
  trackVolumesByName: Map<string, string>;
  // MainTrack mixer Manual volume.
  mainVolume?: string;
  // Every old locator whose name starts with a song number, by that number, in time order.
  locators: Map<number, Element[]>;
  // Per-old-song-number clip SampleVolume values, keyed by `${relativePath}\0${occurrence}`.
  clipVolumes: Map<number, Map<string, string>>;
};

export type LocatorCarry = {
  // Each untouched song's NEW 1-based song number, mapped to its OLD 1-based song number.
  untouched: Map<number, number>;
  // The NEW song numbers whose End region the new build decides: a song before the edited position whose placed
  // transition (timeline.ts) is a pad or changed by the edit.
  boundary: Set<number>;
  // The untouched songs' NEW numbers whose overlap the edit takes away: the sections from the song's Ending on, which the
  // old set never held, come back.
  uncut: Set<number>;
  // Each OLD song number's start beat in the old set.
  oldStarts: Map<number, number>;
  placed: PlacedSong[];
};

// `<song number> <separator> <section name>`, matching set-parser.ts.
const LOCATOR = /^\s*(\d+)\s*[-\u2013\u2014]\s*(.*?)\s*$/;
const END = 'End';
const PAD_OUT = 'Pad Out';
const EPS = 1e-4;

export function extractLiveEdits(document: AlsDocument): LiveEdits {
  const liveSet = child(document.root, 'LiveSet');
  const trackVolumesById = new Map<string, string>();
  const trackVolumesByName = new Map<string, string>();
  const tracks = childElements(child(liveSet, 'Tracks'));
  for (const track of tracks) {
    const volume = optionalValue(track, 'DeviceChain', 'Mixer', 'Volume', 'Manual');
    if (volume === undefined) continue;
    const id = track.attributes.Id;
    if (id !== undefined) trackVolumesById.set(`${track.name}:${id}`, volume);
    const nameKey = trackNameKey(track);
    if (nameKey !== undefined && !trackVolumesByName.has(nameKey)) trackVolumesByName.set(nameKey, volume);
  }
  const mainTrack = optionalChild(liveSet, 'MainTrack');
  const mainVolume = mainTrack ? optionalValue(mainTrack, 'DeviceChain', 'Mixer', 'Volume', 'Manual') : undefined;

  const sorted = sortedLocators(liveSet);
  const locators = new Map<number, Element[]>();
  for (const locator of sorted) {
    const number = songNumber(locator);
    if (number === undefined) continue;
    locators.set(number, [...(locators.get(number) ?? []), structuredClone(locator)]);
  }

  const clipVolumes = extractClipVolumes(liveSet, sorted);

  return { trackVolumesById, trackVolumesByName, ...(mainVolume === undefined ? {} : { mainVolume }), locators, clipVolumes };
}

export function applyLiveEdits(document: AlsDocument, edits: LiveEdits, carry: LocatorCarry): void {
  const liveSet = child(document.root, 'LiveSet');

  for (const track of childElements(child(liveSet, 'Tracks'))) {
    const id = track.attributes.Id;
    const byId = id === undefined ? undefined : edits.trackVolumesById.get(`${track.name}:${id}`);
    const nameKey = trackNameKey(track);
    const byName = nameKey === undefined ? undefined : edits.trackVolumesByName.get(nameKey);
    const volume = byId ?? byName;
    if (volume === undefined) continue;
    const manual = optionalChild(track, 'DeviceChain', 'Mixer', 'Volume', 'Manual');
    if (manual) manual.attributes.Value = volume;
  }
  if (edits.mainVolume !== undefined) {
    const mainManual = optionalChild(liveSet, 'MainTrack', 'DeviceChain', 'Mixer', 'Volume', 'Manual');
    if (mainManual) mainManual.attributes.Value = edits.mainVolume;
  }

  // Per-song clip SampleVolume on untouched songs, found by the new build's own locators.
  const built = sortedLocators(liveSet);
  applyClipVolumes(liveSet, built, edits.clipVolumes, carry.untouched);

  replaceListItems(child(liveSet, 'Locators'), 'Locators', numbered(byTime(carriedLocators(built, edits.locators, carry), (locator) => valueOf(locator, 'Time'))));
}

// The new set's locators: the new build's for a touched song and for an untouched song the old set holds none of; the
// old set's, moved and renumbered, for every other untouched song. A boundary song takes its End and Pad Out from the new
// build and every other locator before that End from the old set, so a section dragged or deleted in Live never comes
// back where the library has it. Only the sections the old set never held, an uncut song's from its Ending on, come from
// the new build too, each unless Live saved a locator at its place.
function carriedLocators(built: Element[], old: Map<number, Element[]>, { untouched, boundary, uncut, oldStarts, placed }: LocatorCarry): Element[] {
  const fresh = new Map<number, Element[]>();
  const unnumbered: Element[] = [];
  for (const locator of built) {
    const number = songNumber(locator);
    if (number === undefined) unnumbered.push(locator);
    else fresh.set(number, [...(fresh.get(number) ?? []), locator]);
  }
  const result = [...unnumbered];
  for (const { number, offset, song } of placed) {
    const own = fresh.get(number) ?? [];
    const oldNumber = untouched.get(number);
    const kept = oldNumber === undefined ? undefined : old.get(oldNumber);
    if (oldNumber === undefined || kept === undefined || kept.length === 0) {
      result.push(...own);
      continue;
    }
    const oldStart = oldStarts.get(oldNumber);
    if (oldStart === undefined) throw new Error(`Song ${oldNumber} of the set being edited has no start beat in its recipe.`);
    const carried = (locator: Element) => carriedLocator(locator, number, offset - oldStart);
    if (!boundary.has(number)) {
      result.push(...kept.map(carried));
      continue;
    }
    const newEnd = own.find((locator) => section(locator) === END);
    const endAt = newEnd === undefined ? Infinity : localTime(newEnd, offset);
    const saved = kept.filter((locator) => !isEndRegion(locator) && localTime(locator, oldStart) < endAt - EPS);
    const cutFrom = (uncut.has(number) ? findEnding(song) : undefined) ?? Infinity;
    const comesBack = (locator: Element) => {
      const at = localTime(locator, offset);
      return !isEndRegion(locator) && at >= cutFrom - EPS && !saved.some((candidate) => Math.abs(localTime(candidate, oldStart) - at) < EPS);
    };
    const back = own.filter(comesBack);
    const placesOf = (locators: Element[], start: number) => locators.map((locator) => ({ name: readFlags(section(locator) ?? '').name, at: localTime(locator, start) }));
    const holds = [...placesOf(saved, oldStart), ...placesOf(back, offset)].toSorted((a, b) => a.at - b.at);
    for (const locator of back) recountJump(locator, placesOf(own, offset), holds);
    result.push(...saved.map(carried), ...back, ...own.filter(isEndRegion));
  }
  return result;
}

type SectionPlace = { name: string; at: number };

// The planned jump of a section that comes back counts its target's `@n` on the library's sections, and Live may have
// saved more or fewer of that name, or have them elsewhere. It is counted again on the sections the song holds now. With
// the target gone, the song holds fewer than the library, and the jump gets the library's count: past the last one, so
// it lands on no other section and the set's warnings name it.
function recountJump(locator: Element, library: SectionPlace[], holds: SectionPlace[]): void {
  const written = section(locator) ?? '';
  const { name, jump, ...flags } = readFlags(written);
  if (jump === undefined) return;
  const planned = itemsNamed(library, jump.name);
  const now = itemsNamed(holds, jump.name);
  const found = whereNow(planned, now, (jump.occurrence ?? 1) - 1);
  const count = found === undefined ? planned.length : found + 1;
  const occurrence = count === 1 && now.length <= 1 ? null : count;
  setValue(locator, ['Name'], valueOf(locator, 'Name').replace(written, () => withFlags(name, { ...flags, jump: { name: jump.name, occurrence } })));
}

// Which of the sections a song holds `now` is the library's `planned` section at `index`, all of one name and in time
// order; undefined when it is gone. A section on its library beat is that section. Of the others, as many now as the
// library had were dragged, and keep their order; otherwise the two nearest each other are one section, then the next
// two, until the target has its own or none is left.
function whereNow(planned: SectionPlace[], now: SectionPlace[], index: number): number | undefined {
  const same = (a: SectionPlace, b: SectionPlace) => Math.abs(a.at - b.at) < EPS;
  const target = planned[index];
  if (target === undefined) return undefined;
  const still = now.findIndex((place) => same(place, target));
  if (still >= 0) return still;
  let lost = planned.filter((place) => !now.some((held) => same(held, place)));
  let moved = now.filter((held) => !planned.some((place) => same(held, place)));
  if (lost.length === moved.length) return now.indexOf(moved[lost.indexOf(target)]!);
  while (moved.length > 0) {
    const pairs = lost.flatMap((from) => moved.map((to) => ({ from, to, apart: Math.abs(from.at - to.at) })));
    const nearest = pairs.reduce((best, pair) => (pair.apart < best.apart ? pair : best));
    if (nearest.from === target) return now.indexOf(nearest.to);
    lost = lost.filter((place) => place !== nearest.from);
    moved = moved.filter((place) => place !== nearest.to);
  }
  return undefined;
}

function carriedLocator(locator: Element, number: number, delta: number): Element {
  const copy = structuredClone(locator);
  setValue(copy, ['Name'], valueOf(copy, 'Name').replace(/^(\s*)\d+/, `$1${number}`));
  setValue(copy, ['Time'], String(Number(valueOf(copy, 'Time')) + delta));
  return copy;
}

function songNumber(locator: Element): number | undefined {
  const parsed = LOCATOR.exec(valueOf(locator, 'Name'));
  return parsed?.[1] === undefined ? undefined : Number(parsed[1]);
}

function isEndRegion(locator: Element): boolean {
  const name = section(locator);
  return name === END || name === PAD_OUT;
}

function section(locator: Element): string | undefined {
  return LOCATOR.exec(valueOf(locator, 'Name'))?.[2];
}

function localTime(locator: Element, start: number): number {
  return Number(valueOf(locator, 'Time')) - start;
}

type SongSpan = { songNumber: number; start: number; end: number };

function songSpans(locators: Element[]): SongSpan[] {
  const starts = new Map<number, number>();
  for (const locator of locators) {
    const parsed = LOCATOR.exec(valueOf(locator, 'Name'));
    if (!parsed?.[1]) continue;
    const songNumber = Number(parsed[1]);
    const time = Number(valueOf(locator, 'Time'));
    const existing = starts.get(songNumber);
    if (existing === undefined || time < existing) starts.set(songNumber, time);
  }
  const ordered = [...starts.entries()].sort(([, a], [, b]) => a - b);
  return ordered.map(([songNumber, start], index) => ({
    songNumber,
    start,
    end: ordered[index + 1]?.[1] ?? Infinity,
  }));
}

function songAtBeat(spans: SongSpan[], beat: number): number | undefined {
  // Small epsilon handles floating-point drift on clip starts sitting right on a song's start beat.
  for (const span of spans) {
    if (beat >= span.start - EPS && beat < span.end - EPS) return span.songNumber;
  }
  return undefined;
}

function isPadTrack(track: Element): boolean {
  return track.name === 'AudioTrack' && optionalValue(track, 'TrackGroupId') === '-1' && optionalValue(track, 'Name', 'EffectiveName') === PAD_TRACK;
}

function extractClipVolumes(liveSet: Element, locators: Element[]): Map<number, Map<string, string>> {
  const spans = songSpans(locators);
  const result = new Map<number, Map<string, string>>();
  const seen = new Map<string, number>();
  for (const track of childElements(child(liveSet, 'Tracks'), 'AudioTrack')) {
    if (isPadTrack(track)) continue;
    const events = optionalChild(track, 'DeviceChain', 'MainSequencer', 'Sample', 'ArrangerAutomation', 'Events');
    if (!events) continue;
    for (const clip of childElements(events, 'AudioClip')) {
      const start = Number(optionalValue(clip, 'CurrentStart'));
      const relativePath = optionalValue(clip, 'SampleRef', 'FileRef', 'RelativePath');
      const volume = optionalValue(clip, 'SampleVolume');
      if (!Number.isFinite(start) || relativePath === undefined || volume === undefined) continue;
      const songNumber = songAtBeat(spans, start);
      if (songNumber === undefined) continue;
      const countKey = `${songNumber}\0${relativePath}`;
      const occurrence = seen.get(countKey) ?? 0;
      seen.set(countKey, occurrence + 1);
      const songMap = result.get(songNumber) ?? new Map<string, string>();
      songMap.set(`${relativePath}\0${occurrence}`, volume);
      result.set(songNumber, songMap);
    }
  }
  return result;
}

function applyClipVolumes(liveSet: Element, locators: Element[], clipVolumes: Map<number, Map<string, string>>, untouched: Map<number, number>): void {
  const spans = songSpans(locators);
  const seen = new Map<string, number>();
  for (const track of childElements(child(liveSet, 'Tracks'), 'AudioTrack')) {
    if (isPadTrack(track)) continue;
    const events = optionalChild(track, 'DeviceChain', 'MainSequencer', 'Sample', 'ArrangerAutomation', 'Events');
    if (!events) continue;
    for (const clip of childElements(events, 'AudioClip')) {
      const start = Number(optionalValue(clip, 'CurrentStart'));
      const relativePath = optionalValue(clip, 'SampleRef', 'FileRef', 'RelativePath');
      if (!Number.isFinite(start) || relativePath === undefined) continue;
      const newSongNumber = songAtBeat(spans, start);
      if (newSongNumber === undefined) continue;
      const countKey = `${newSongNumber}\0${relativePath}`;
      const occurrence = seen.get(countKey) ?? 0;
      seen.set(countKey, occurrence + 1);
      const oldSongNumber = untouched.get(newSongNumber);
      if (oldSongNumber === undefined) continue;
      const volume = clipVolumes.get(oldSongNumber)?.get(`${relativePath}\0${occurrence}`);
      if (volume === undefined) continue;
      const volumeEl = optionalChild(clip, 'SampleVolume');
      if (volumeEl) volumeEl.attributes.Value = volume;
    }
  }
}

function sortedLocators(liveSet: Element): Element[] {
  const list = optionalChild(liveSet, 'Locators', 'Locators');
  if (!list) return [];
  return byTime(childElements(list, 'Locator'), (locator) => valueOf(locator, 'Time'));
}

function trackNameKey(track: Element): string | undefined {
  const effectiveName = optionalValue(track, 'Name', 'EffectiveName');
  if (effectiveName === undefined) return undefined;
  const groupId = optionalValue(track, 'TrackGroupId') ?? '';
  return `${track.name}:${effectiveName}:${groupId}`;
}

function optionalChild(parent: Element, ...path: string[]): Element | undefined {
  let current: Element | undefined = parent;
  for (const name of path) {
    current = childElements(current, name)[0];
    if (!current) return undefined;
  }
  return current;
}

function optionalValue(parent: Element, ...path: string[]): string | undefined {
  return optionalChild(parent, ...path)?.attributes.Value;
}
