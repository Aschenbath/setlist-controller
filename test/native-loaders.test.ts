import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAtemKind, openMidiInput } from '../src/server/native-loaders.ts';
import { manualMidiInput } from '../src/server/midi-input.ts';
import { fakeSwitcher } from './fake-switcher.ts';

// The loaders main.ts calls for the two native packages, each given a load in place of its dynamic
// import, so no test loads the ATEM library or the CoreMIDI binding.

afterEach(() => {
  vi.restoreAllMocks();
});

const GOOD_ATEM = { host: '192.168.10.240', pro: 1, camera: 2 };
const ATEM_LOG = 'Setlist server: could not load the ATEM library, so the ATEM does nothing';
const MIDI_LOG = 'Setlist server: could not open MIDI, so the foot pedal does nothing';

describe('an ATEM library that fails to load', () => {
  it('gives an ATEM kind whose every section is disabled with the reason, and logs it', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('no prebuild for this Mac');

    const kind = await loadAtemKind(() => Promise.reject(error));

    expect(kind.label).toBe('ATEM');
    expect(kind.create(GOOD_ATEM)).toEqual({ problems: ['The ATEM library could not be loaded: no prebuild for this Mac'] });
    expect(logged).toHaveBeenCalledWith(ATEM_LOG, error);
  });

  it('shows a load failure that is not an Error as it was thrown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const kind = await loadAtemKind(() => Promise.reject('dlopen failed'));

    expect(kind.create(GOOD_ATEM)).toEqual({ problems: ['The ATEM library could not be loaded: dlopen failed'] });
  });
});

describe('an ATEM library that loads', () => {
  it('builds the ATEM target, with its Pro and Camera buttons, on the library\'s client, and logs nothing', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const switcher = fakeSwitcher();
    const atemSwitcher = vi.fn(() => switcher);

    const kind = await loadAtemKind(async () => ({ atemSwitcher }));
    const made = kind.create(GOOD_ATEM);

    expect(kind.label).toBe('ATEM');
    expect('target' in made && made.target).toMatchObject({
      name: 'atem',
      label: 'ATEM',
      buttons: [
        { id: 'pro', label: 'Pro' },
        { id: 'camera', label: 'Camera' },
      ],
    });
    expect(atemSwitcher).toHaveBeenCalledTimes(1);
    if (!('target' in made)) throw new Error('the ATEM kind made no target');
    const statuses: string[] = [];
    await made.target.start({ status: (status) => void statuses.push(status), changedByHand() {}, movedOut() {}, state() {}, indicator() {}, actedOn() {}, missed() {}, problem() {}, pick() {}, fileChanged() {}, switched() {} });
    expect(switcher).toMatchObject({ host: '192.168.10.240', connects: 1 });
    expect(statuses).toEqual(['online']);
    await made.target.stop();
    expect(switcher.closed).toBe(true);
    expect(logged).not.toHaveBeenCalled();
  });
});

describe('the MIDI input', () => {
  it('is unavailable, with the reason on the setup screen, when the CoreMIDI adapter fails to load, and logs it', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('Cannot find module @julusian/midi');

    const input = await openMidiInput(() => Promise.reject(error));

    expect(input.state).toEqual({ kind: 'unavailable', message: 'Cannot find module @julusian/midi' });
    expect(logged).toHaveBeenCalledWith(MIDI_LOG, error);
  });

  it('is unavailable, with the reason, when the native binding did not load and starting the input throws', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('The native MIDI library is not loaded');
    const startCoreMidiInput = () => {
      throw error;
    };

    const input = await openMidiInput(async () => ({ startCoreMidiInput }));

    expect(input.state).toEqual({ kind: 'unavailable', message: 'The native MIDI library is not loaded' });
    expect(logged).toHaveBeenCalledWith(MIDI_LOG, error);
  });

  it('is the CoreMIDI input itself when it starts', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const started = manualMidiInput();

    const input = await openMidiInput(async () => ({ startCoreMidiInput: () => started }));

    expect(input).toBe(started);
    expect(logged).not.toHaveBeenCalled();
  });
});
