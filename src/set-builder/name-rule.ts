import { nameKey, namesMatch as sameName } from '../shared/match-name.ts';

export { nameKey, sameName };

// The name rule a plan's names are matched by, a song title against a folder's title, a service type against the one
// asked for: the shared rule of src/shared/match-name.ts. It is not library.ts's short-name rule, which matches a part of a
// folder name for a typed command.

// Whether a Planning Center order entry names a song file's section: the section's name is the entry's, or the entry's
// followed by white space and a whole number, both by the name rule, so "Chorus" names "Chorus", "Chorus 1" and
// "chorus  2", and never "Pre Chorus" or "Chorus Tag"; "Chorus 1" never names a bare "Chorus". The set builder's alone:
// ProPresenter, Eos and Charts keep the exact rule in src/shared/match-name.ts.
export function orderNameMatches(entry: string, section: string): boolean {
  const plan = nameKey(entry);
  const name = nameKey(section);
  return name === plan || (name.startsWith(`${plan} `) && /^\d+$/.test(name.slice(plan.length + 1)));
}
