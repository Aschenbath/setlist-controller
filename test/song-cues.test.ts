import { describe, expect, it } from 'vitest';
import type { EosCue } from '../src/set-builder/eos.ts';
import { findSongCues } from '../src/set-builder/song-cues.ts';

// Which cues of the cue list a set with fewer songs than the list has song cues owns: each song cue past the set's last
// song is an unused song's cue, and no song of the set takes it over, colours it or counts it into its chain. And the
// number a copy of the last song cue gets in a set with more songs than song cues.

const cue = (number: string, label: string, runsOn: Partial<EosCue> = {}): EosCue => ({ number, label, link: null, follow: false, hang: false, ...runsOn });
const songs = (...titles: string[]) => titles.map((title, index) => ({ position: index + 1, title }));
const OPTIONS = { songCueLabel: 'Song {n}', cueList: 1 };
const PROBLEM = "A song's chain has to end before another song's cue.";

describe('a chain in a set with fewer songs than song cues', () => {
  it('stops on a chain that runs on into an unused song cue, as a full set stops on it, and names the cue', () => {
    const list = [cue('1', 'Song 1'), cue('11', 'Song 2', { follow: true }), cue('22', 'Song 3'), cue('35', 'Closing')];

    expect(findSongCues(list, songs('Grace', 'Amen', 'Jesus'), OPTIONS)).toEqual({ problem: `the chain of cue 1/11 (song 2, Amen) runs on into cue 1/22, the cue of song 3, Jesus. ${PROBLEM}` });
    expect(findSongCues(list, songs('Grace', 'Amen'), OPTIONS)).toEqual({ problem: `the chain of cue 1/11 (song 2, Amen) runs on into cue 1/22, the cue for song 3, which this set does not have. ${PROBLEM}` });
  });

  it('stops on one that gets there through a build, by a hang or by a link, in any letter case and spacing of the label', () => {
    const through = [cue('1', 'Song 1'), cue('11', 'Song 2', { follow: true }), cue('12', '', { hang: true }), cue('22', ' SONG  3 ')];
    expect(findSongCues(through, songs('Grace', 'Amen'), OPTIONS)).toEqual({ problem: `the chain of cue 1/11 (song 2, Amen) runs on into cue 1/22, the cue for song 3, which this set does not have. ${PROBLEM}` });
    const linked = [cue('1', 'Song 1', { follow: true, link: { cue: '33' } }), cue('11', 'Song 2'), cue('22', 'Song 3'), cue('33', 'Song 4')];
    expect(findSongCues(linked, songs('Grace', 'Amen'), OPTIONS)).toEqual({ problem: `the chain of cue 1/1 (song 1, Grace) runs on into cue 1/33, the cue for song 4, which this set does not have. ${PROBLEM}` });
  });

  it("stops on one that runs on into the cue of a song an edit dropped, still labelled with that song's title", () => {
    const list = [cue('1', 'Grace'), cue('11', 'Amen', { follow: true }), cue('22', 'Jesus')];

    expect(findSongCues(list, songs('Grace', 'Amen'), { ...OPTIONS, previousTitles: ['Grace', 'Amen', 'Jesus'] })).toEqual({
      problem: `the chain of cue 1/11 (song 2, Amen) runs on into cue 1/22, the cue for song 3, which this set does not have. ${PROBLEM}`,
    });
  });

  it("stops on one that links into a later cue of an unused song's chain, with the line a full set prints, the cue's label in place of the title it does not know", () => {
    const list = [cue('1', 'Song 1'), cue('11', 'Song 2', { follow: true, link: { cue: '23' } }), cue('22', 'Song 3', { hang: true }), cue('23', ''), cue('35', 'Closing')];
    const line = (title: string) => ({ problem: `the chain of cue 1/22 (song 3, ${title}) runs on into cue 1/23, which is in the chain of cue 1/11 (song 2, Amen). A cue can be in the chain of one song only.` });

    expect(findSongCues(list, songs('Grace', 'Amen', 'Jesus'), OPTIONS)).toEqual(line('Jesus'));
    expect(findSongCues(list, songs('Grace', 'Amen'), OPTIONS)).toEqual(line('Song 3'));
    // The song an edit dropped, whose cue still holds its title.
    const dropped = list.map((entry) => (entry.number === '22' ? { ...entry, label: 'Jesus' } : entry));
    expect(findSongCues(dropped, songs('Grace', 'Amen'), { ...OPTIONS, previousTitles: ['Grace', 'Amen', 'Jesus'] })).toEqual(line('Jesus'));
  });

  it("stops on one that links into the end of an unused song's longer chain", () => {
    const list = [cue('1', 'Song 1', { follow: true, link: { cue: '24' } }), cue('11', 'Song 2'), cue('22', 'Song 3', { follow: true }), cue('23', '', { hang: true }), cue('24', '')];

    expect(findSongCues(list, songs('Grace', 'Amen'), OPTIONS)).toEqual({
      problem: 'the chain of cue 1/22 (song 3, Song 3) runs on into cue 1/24, which is in the chain of cue 1/1 (song 1, Grace). A cue can be in the chain of one song only.',
    });
  });

  it("leaves an unused song's chain alone when no song of the set runs on into it, wherever it leads", () => {
    const list = [cue('1', 'Song 1'), cue('11', 'Song 2', { follow: true }), cue('12', ''), cue('22', 'Song 3', { follow: true }), cue('23', '', { follow: true, link: { cue: '99' } }), cue('33', 'Song 4', { follow: true, link: { cue: '11' } }), cue('44', 'Song 5', { hang: true, link: { cue: '45' } }), cue('45', '', { hang: true, link: { cue: '44' } })];

    expect(findSongCues(list, songs('Grace', 'Amen'), OPTIONS)).toMatchObject({ songCues: [{ chain: [] }, { chain: ['12'] }], restore: ['22'] });
  });

  it('keeps a chain that ends before the unused song cue, and gives that cue its own colour back', () => {
    const list = [cue('1', 'Song 1'), cue('11', 'Song 2', { follow: true }), cue('12', ''), cue('22', 'Song 3'), cue('35', 'Closing')];

    expect(findSongCues(list, songs('Grace', 'Amen'), OPTIONS)).toEqual({
      songCues: [
        { song: { position: 1, title: 'Grace' }, cue: '1', chain: [], unlabelled: true },
        { song: { position: 2, title: 'Amen' }, cue: '11', chain: ['12'], unlabelled: true },
      ],
      restore: ['22'],
      reset: [],
    });
  });

  it('keeps a chain into a cue that only holds a number, such as a build of its own name', () => {
    const list = [cue('1', 'Song 1'), cue('11', 'Song 2', { follow: true }), cue('12', 'Song 2 build 3'), cue('35', 'Closing')];

    expect(findSongCues(list, songs('Grace', 'Amen'), OPTIONS)).toMatchObject({ songCues: [{ chain: [] }, { chain: ['12'] }] });
  });
});

describe('the number of a copy, for a song past the last song cue', () => {
  const COPY = songs('Grace', 'Amen', 'Jesus', 'Hope');
  const list = (source: string, ...after: EosCue[]) => [cue('1', 'Song 1'), cue('11', 'Song 2'), cue(source, 'Song 3'), ...after];

  it.each([
    { name: 'has two decimal places when one holds no number: between 22.9 and 23 it is 22.95', source: '22.9', after: [cue('23', 'Prayer')], copy: '22.95' },
    { name: 'has three decimal places when two hold no number: between 22.99 and 23 it is 22.995', source: '22.99', after: [cue('23', 'Prayer')], copy: '22.995' },
    { name: 'is the next whole number after a decimal cue: after 22.5 and before 35 it is 23', source: '22.5', after: [cue('35', 'Closing')], copy: '23' },
    { name: 'is the next whole number after the last cue of the list: after 38 it is 39, and no cue comes after it', source: '38', after: [], copy: '39' },
  ])('$name', ({ source, after, copy }) => {
    expect(findSongCues(list(source, ...after), COPY, OPTIONS)).toMatchObject({ songCues: [{}, {}, { cue: source }, { cue: copy, copyOf: { cue: source } }], restore: after.map(({ number }) => number) });
  });

  it('is a problem that names the song and the two cues when the cue after the song cue is a thousandth after it', () => {
    expect(findSongCues(list('22', cue('22.001', 'Offering')), COPY, OPTIONS)).toEqual({
      problem: 'cue list 1 has no cue number free between cue 1/22 and cue 1/22.001 for the copy song 4, Hope, needs.',
    });
  });
});
