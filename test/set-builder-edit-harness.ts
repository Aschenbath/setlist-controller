import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { afterEach, expect } from 'vitest';
import { recipePath, type SetRecipe } from '../src/set-builder/recipe.ts';
import type { SetManifest } from '../src/shared/set-manifest.ts';
import type { Rig } from './harness.ts';
import { readSetXml, removeWorkspaces, runBuildSet, type Workspace } from './set-builder-harness.ts';
import type { ScriptResult } from './package-script.ts';

// What the test files of `pnpm build-set edit` share: the run of the command, the reads of the recipe and the manifest,
// and the edits a person makes in Live, written into the Live set. The tests sit in several files so that the shards
// and the workers run them side by side. Each test file calls closeAfterEach.

export const fakes: { close(): Promise<void> }[] = [];
export let rig: Rig | undefined;

export const closeAfterEach = () => afterEach(async () => {
  await rig?.close();
  rig = undefined;
  await Promise.all(fakes.splice(0).map((fake) => fake.close()));
  await removeWorkspaces();
});

export function run(args: string[], env: NodeJS.ProcessEnv = {}): Promise<ScriptResult> {
  return runBuildSet(args, { env });
}

export const buildPaths = (workspace: Workspace) => [
  '--library',
  workspace.library,
  '--template',
  workspace.template,
  '--output-root',
  workspace.outputRoot,
  '--set-manifest',
  workspace.setManifest,
  '--show-folder',
  workspace.showFolder,
];

export async function readRecipeJson(folder: string): Promise<SetRecipe> {
  return JSON.parse(await readFile(recipePath(folder), 'utf8')) as SetRecipe;
}

// The manifest a build or an edit wrote, each song checked for the durations they give it and then shown without them,
// which test/set-builder-durations.test.ts checks.
export async function readManifestJson(path: string): Promise<SetManifest> {
  const manifest = JSON.parse(await readFile(path, 'utf8')) as SetManifest;
  for (const song of manifest.songs) expect(song.durations?.sections.length, song.title).toBeGreaterThan(0);
  return {
    songs: manifest.songs.map((song) => {
      const copy = { ...song };
      delete copy.durations;
      return copy;
    }),
  };
}

export async function mutateAlsXml(alsPath: string, edit: (xml: string) => string): Promise<void> {
  const xml = await readSetXml(alsPath);
  const next = edit(xml);
  if (next === xml) throw new Error(`No XML change applied to ${alsPath}`);
  await writeFile(alsPath, gzipSync(next));
}

// Replaces the first (or `occurrence`th, 0-based) locator whose Name equals `from` with `to`.
export function renameLocator(xml: string, from: string, to: string, occurrence = 0): string {
  let seen = 0;
  return xml.replaceAll(`<Name Value="${from}" />`, (match) => {
    const replace = seen === occurrence;
    seen += 1;
    return replace ? `<Name Value="${to}" />` : match;
  });
}

// An import is read-only, so the test that starts a rig hands it over here, to be closed after the test.
export const setRig = (next: Rig | undefined) => void (rig = next);
