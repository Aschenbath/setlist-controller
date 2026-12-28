import { child, childElements, replaceItems, replaceListItems, setValue, type Element } from './als.ts';
import { cuesTrack } from './template.ts';
import { fileClip, numbered } from './write-set.ts';

// The spoken cues in the built set: one Session clip per cue on the template's CUES track, in the slot the shared rule
// gives it (cueSlots in src/shared/spoken-cues.ts), which the controller fires with /live/clip_slot/fire. The
// arrangement is left as it is.

// One rendered spoken cue, as its clip and its file in the project need it.
export type CueFile = {
  // Its slot on the CUES track, from 0.
  slot: number;
  // The clip's name, `<song number> - <section name>`, which names its file too.
  name: string;
  // The WAV, 16-bit mono, one bar long.
  bytes: Buffer;
  frames: number;
  sampleRate: number;
  // The bar it lasts, in quarter-note beats, and the time signature it is written in.
  beats: number;
  numerator: number;
  denominator: number;
  // The modification time, in Unix seconds, the build gives its file, as Live records it for a clip's file.
  modified: number;
};

// Where a cue's file goes, as the path from the project folder: its own folder beside the songs' and the pads'. A
// slash or a colon in a section name, which a file name cannot hold, becomes a hyphen.
export function cueProjectFile(cue: Pick<CueFile, 'name'>): string {
  return `Songs/_cues/${cue.name.replaceAll(/[/:]/g, '-')}.wav`;
}

// Writes each cue's clip into its slot of the CUES track's Session clips, the main sequencer's, never the freeze
// sequencer's. When the clips need more slots than the template has scenes, scenes are added (addScenes) first. `shape`
// is a song clip, which each cue clip copies so it takes the shape Live writes for an unwarped clip, as a pad clip does.
// buildSet writes cues only for a template with a CUES track, so the throw is a guard.
export function placeCues(liveSet: Element, cues: CueFile[], shape: Element, projectFolder: string): void {
  if (cues.length === 0) return;
  const track = cuesTrack(liveSet);
  if (!track) throw new Error('The template has no CUES track for the spoken cues.');
  addScenes(liveSet, Math.max(...cues.map((cue) => cue.slot)) + 1);
  const slots = childElements(child(track, 'DeviceChain', 'MainSequencer', 'ClipSlotList'), 'ClipSlot');
  for (const cue of cues) {
    const slot = slots[cue.slot];
    if (!slot) throw new Error(`The CUES track has no slot ${cue.slot}.`);
    replaceListItems(child(slot, 'ClipSlot'), 'Value', [cueClip(cue, shape, projectFolder)]);
  }
}

// The template's scenes grown to `count`, when it has fewer: each added scene a copy of its last, its Id numbered on, and
// an empty slot added to every clip slot list that holds one slot per scene (every track's main and freeze sequencer's,
// and the main track's), a copy of its last slot emptied, so every track keeps one slot per scene. A return track's
// list, which holds none, stays as it is.
function addScenes(liveSet: Element, count: number): void {
  const scenes = childElements(child(liveSet, 'Scenes'), 'Scene');
  const last = scenes.at(-1);
  if (scenes.length >= count || !last) return;
  const added = count - scenes.length;
  for (const { parent, list } of clipSlotLists(liveSet)) {
    const slots = childElements(list, 'ClipSlot');
    const lastSlot = slots.at(-1);
    if (slots.length !== scenes.length || !lastSlot) continue;
    const empty = structuredClone(lastSlot);
    replaceListItems(child(empty, 'ClipSlot'), 'Value', []);
    replaceItems(parent, list, numbered([...slots, ...Array.from({ length: added }, () => structuredClone(empty))]));
  }
  replaceListItems(liveSet, 'Scenes', numbered([...scenes, ...Array.from({ length: added }, () => structuredClone(last))]));
}

// Every ClipSlotList in the set, at any depth, with the element that holds it.
function clipSlotLists(parent: Element): { parent: Element; list: Element }[] {
  return childElements(parent).flatMap((node) => (node.name === 'ClipSlotList' ? [{ parent, list: node }] : clipSlotLists(node)));
}

// The Session clip that plays one cue: the clip of its file (fileClip), lasting the cue's bar, and launched at the global
// quantization (the Sunday set holds it at 1 Bar). Its warp markers are the cue's own, beat 0 on second 0 and its bar's
// end on its file's end.
function cueClip(cue: CueFile, shape: Element, projectFolder: string): Element {
  const seconds = cue.frames / cue.sampleRate;
  const file = { path: cueProjectFile(cue), size: cue.bytes.length, modified: cue.modified, frames: cue.frames, sampleRate: cue.sampleRate };
  const clip = fileClip(shape, { name: cue.name, start: 0, end: cue.beats, from: 0, seconds, file }, projectFolder);
  setValue(clip, ['LaunchMode'], '0');
  setValue(clip, ['LaunchQuantisation'], '0');
  setValue(clip, ['IsWarped'], 'false');
  const signatures = childElements(child(clip, 'TimeSignature', 'TimeSignatures'), 'RemoteableTimeSignature');
  const [signature] = signatures;
  if (signature) {
    setValue(signature, ['Numerator'], String(cue.numerator));
    setValue(signature, ['Denominator'], String(cue.denominator));
    setValue(signature, ['Time'], '0');
    replaceListItems(child(clip, 'TimeSignature'), 'TimeSignatures', [signature]);
  }
  const marker = childElements(child(clip, 'WarpMarkers'), 'WarpMarker')[0];
  if (marker) {
    const start = { ...structuredClone(marker), attributes: { ...marker.attributes, Id: '0', SecTime: '0', BeatTime: '0' } };
    const end = { ...structuredClone(marker), attributes: { ...marker.attributes, Id: '1', SecTime: String(seconds), BeatTime: String(cue.beats) } };
    replaceListItems(clip, 'WarpMarkers', [start, end]);
  }
  return clip;
}
