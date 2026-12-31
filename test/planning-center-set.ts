import { chmod, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { readFixtures, requestKey, startPlanningCenter, type PlanningCenter } from './planning-center-fake.ts';
import type { ScriptResult } from './package-script.ts';
import { addPad, addPadTrack, buildPaths, copySongAs, createWorkspace, GOODNESS, GRACE, GREAT_ARE, removeWorkspaces, runBuildSet, type Workspace } from './set-builder-harness.ts';

// What the tests of a set built from a Planning Center plan share: the two recorded plans, the fake that answers from
// them, the token file, and the run of the command. Every run points the command at the fake by PCO_API_BASE and at a
// token file in its workspace by PCO_ENV, so none reaches the real API or reads the real token.

export const CLIENT_ID = 'fake-client-id-3f9a';
export const SECRET = 'fake-secret-b71c';

// The recorded November 1 plan: This Is Amazing Grace in D at 98 BPM in 4/4, Great Are You Lord in D at 72 BPM in 6/8,
// Fall Like Rain in E at 70 BPM in 4/4, then a "Prayer" after the message. The fixture library has no Fall Like Rain.
export const NOVEMBER_1 = '2026-11-01';
export const NOVEMBER_1_ITEMS = '/service_types/997539/plans/90897397/items?include=song,key,arrangement&per_page=100';
export const FALL_LIKE_RAIN = 'Fall Like Rain-Passion-E-70.00bpm';

// The Phase 0 test plan: WELCOME HOME in F at 134 BPM in 4/4 with an "Overlap" note, Yes And Amen in G at 72 BPM in 4/4,
// an item "Prayer", Fall Like Rain in E at 70 BPM in 4/4, and a second "Prayer" after the message.
export const PHASE_0 = '2027-01-03';
export const PHASE_0_ITEMS = '/service_types/997539/plans/92852532/items?include=song,key,arrangement&per_page=100';
export const PHASE_0_NOTES = '/service_types/997539/plans/92852532/items?include=item_notes&per_page=100';
export const WELCOME_HOME = 'WELCOME HOME-Elevation Rhythm-F-98.00bpm';
export const YES_AND_AMEN = 'Yes And Amen-Jesus Culture-G-72.00bpm';
// Yes And Amen's item in the Phase 0 plan.
export const YES_AND_AMEN_ITEM = '1248613325';

// Every fake a test starts, closed after the test. A test that starts a fake of its own adds it here.
export const fakes: PlanningCenter[] = [];

export const closeAfterEach = () => afterEach(async () => {
  await Promise.all(fakes.splice(0).map((fake) => fake.close()));
  await removeWorkspaces();
});

// The fake Planning Center, which takes CLIENT_ID and `secret` and 401s any other token.
export async function planningCenter(secret = SECRET): Promise<PlanningCenter> {
  const fake = await startPlanningCenter({ clientId: CLIENT_ID, secret });
  fakes.push(fake);
  return fake;
}

// An answer a test gives at `path`, 200 unless it names its status.
export type Replacement = { path: string; status?: number; body: unknown };

// The recorded Planning Center, with each replacement answering at its path: in place of the recorded answer there, or
// as a new one.
export async function planningCenterWith(...replacements: Replacement[]): Promise<PlanningCenter> {
  const fixtures = await readFixtures();
  for (const { path, status = 200, body } of replacements) {
    const at = fixtures.findIndex((fixture) => requestKey(fixture.path) === requestKey(path));
    if (at === -1) fixtures.push({ path, status, body });
    else fixtures[at] = { path, status, body };
  }
  const fake = await startPlanningCenter({ clientId: CLIENT_ID, secret: SECRET, fixtures });
  fakes.push(fake);
  return fake;
}

// The token file, in the workspace, with `mode`.
export async function tokenFile(workspace: Workspace, mode = 0o600): Promise<string> {
  const file = join(workspace.dir, 'pco.env');
  await writeFile(file, `PCO_CLIENT_ID=${CLIENT_ID}\nPCO_SECRET='${SECRET}'\n`);
  await chmod(file, mode);
  return file;
}

// The command as the operator runs it, as pnpm runs the package.json script (test/package-script.ts), against the
// fake and the workspace's token file, with any other environment `env` gives.
export function run(args: string[], fake: PlanningCenter, token: string, env: Record<string, string> = {}): Promise<ScriptResult> {
  return runBuildSet(args, { env: { PCO_API_BASE: fake.base, PCO_ENV: token, ...env } });
}

// A recorded body, as far as a test edits it.
export type ItemRecord = { type: string; id: string; attributes: Record<string, unknown>; relationships?: Record<string, { data: unknown }> };
export type ItemsBody = { data: ItemRecord[]; included?: ItemRecord[]; links?: Record<string, string> };

// A copy of the recorded body at `path`, for a test to derive a case from.
export async function recorded(path: string): Promise<ItemsBody> {
  const fixture = (await readFixtures()).find((each) => requestKey(each.path) === requestKey(path));
  if (fixture === undefined) throw new Error(`No fixture records ${path}`);
  return structuredClone(fixture.body) as ItemsBody;
}

// The record in `body` with item id `id`.
export function item(body: ItemsBody, id: string): ItemRecord {
  const found = body.data.find((record) => record.id === id);
  if (found === undefined) throw new Error(`No item ${id}`);
  return found;
}

// An item note whose text is `content`, on the item with id `id`, in an items body with include=item_notes.
export function addNote(body: ItemsBody, id: string, noteId: string, content: string): void {
  const relationships = (item(body, id).relationships ??= {});
  const links = (relationships.item_notes?.data ?? []) as unknown[];
  relationships.item_notes = { data: [...links, { type: 'ItemNote', id: noteId }] };
  (body.included ??= []).push({ type: 'ItemNote', id: noteId, attributes: { category_name: 'Audio/Visual', content } });
}

// A build's paths, each inside the workspace.
export const paths = buildPaths;
// A listing's library, and its output root in the workspace, so it never looks in the real ~/Music/Ableton/Sets.
export const listPaths = (workspace: Workspace) => ['--library', workspace.library, '--output-root', workspace.outputRoot];

// The workspace a Phase 0 build needs: a folder for each of its songs in the plan's key, made from fixture songs whose
// pairs take an overlap and a pad (grace into great are, great are with a pad into goodness), the template's PAD track,
// and the pad in E. WELCOME HOME starts at 98 BPM in 4/4, and Yes And Amen in 6/8.
export async function phase0Workspace(): Promise<Workspace> {
  const workspace = await createWorkspace();
  await copySongAs(workspace, GRACE, WELCOME_HOME);
  await copySongAs(workspace, GREAT_ARE, YES_AND_AMEN);
  await copySongAs(workspace, GOODNESS, FALL_LIKE_RAIN);
  await addPadTrack(workspace);
  await addPad(workspace, 'E', 120);
  return workspace;
}
