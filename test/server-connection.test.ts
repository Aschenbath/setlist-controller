import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RELOAD, type DeviceHello } from '../src/shared/devices.ts';
import { HEARTBEAT, HEARTBEAT_MS, SILENCE_MS } from '../src/shared/heartbeat.ts';
import { messageFrame } from '../src/shared/messages.ts';
import { connectToServer, type ConnectionOptions, type ServerConnection } from '../web/src/server-connection.ts';

// A WebSocket the test drives by hand: it opens, delivers and closes only when told to.
class FakeSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static all: FakeSocket[] = [];
  readyState = FakeSocket.CONNECTING;
  sent: string[] = [];
  constructor() {
    super();
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    if (this.readyState >= FakeSocket.CLOSING) return;
    this.readyState = FakeSocket.CLOSING;
    setTimeout(() => this.closed(), 0);
  }
  accept() {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }
  deliver(data = '{}') {
    this.dispatchEvent(Object.assign(new Event('message'), { data }));
  }
  closed() {
    if (this.readyState === FakeSocket.CLOSED) return;
    this.readyState = FakeSocket.CLOSED;
    this.dispatchEvent(new Event('close'));
  }
}

class Visibility extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
  wake() {
    this.visibilityState = 'hidden';
    this.dispatchEvent(new Event('visibilitychange'));
    this.visibilityState = 'visible';
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
});

let connection: ServerConnection;

// Connects the page and opens its first socket, which delivers its first snapshot unless `first` stops it short.
function openPage(options: Partial<ConnectionOptions> = {}, first: 'delivers' | 'opens' | 'waits' = 'delivers') {
  const statuses: boolean[] = [];
  const visibility = new Visibility();
  connection = connectToServer({ url: 'ws://server/', onSnapshot: () => {}, onStatus: (open) => statuses.push(open), visibility, ...options });
  const socket = FakeSocket.all[0]!;
  if (first !== 'waits') socket.accept();
  if (first === 'delivers') socket.deliver();
  return { socket, statuses, visibility };
}

afterEach(() => {
  // Closed while the timers are still fake, so none of the connection's own outlives the test.
  connection.close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('reports the connection down when a wake replaces a socket that is closing and every fresh try hangs', () => {
  const { socket: first, statuses, visibility } = openPage();

  first.readyState = FakeSocket.CLOSING;
  visibility.wake();
  first.closed();
  vi.advanceTimersByTime(5000);

  expect(statuses).toEqual([true, false]);
});

it('stays connected across a second wake while the socket the first one replaced still reads open', () => {
  const { statuses, visibility } = openPage();

  visibility.wake();
  visibility.wake();
  FakeSocket.all[2]!.accept();
  FakeSocket.all[2]!.deliver();

  expect(statuses).toEqual([true, true]);
});

it('reports a socket that has heard nothing for the silence limit down, and replaces it at once', () => {
  const { statuses } = openPage();

  vi.advanceTimersByTime(SILENCE_MS);

  expect(statuses).toEqual([true, false]);
  expect(FakeSocket.all).toHaveLength(2);
  const fresh = FakeSocket.all[1]!;
  fresh.accept();
  fresh.deliver();
  expect(statuses).toEqual([true, false, true]);
});

it('keeps one socket, reported up once, while only heartbeats come', () => {
  let snapshots = 0;
  const { socket: first, statuses } = openPage({ onSnapshot: () => (snapshots += 1) });

  for (let elapsed = 0; elapsed < 60_000; elapsed += HEARTBEAT_MS) {
    vi.advanceTimersByTime(HEARTBEAT_MS);
    first.deliver(HEARTBEAT);
  }

  expect(FakeSocket.all).toHaveLength(1);
  expect(statuses).toEqual([true]);
  expect(snapshots).toBe(1);
});

it('reports a fresh socket that a wake opened down when it opens and never sends its snapshot', () => {
  const { statuses, visibility } = openPage();

  visibility.wake();
  const fresh = FakeSocket.all.at(-1)!;
  fresh.accept();
  vi.advanceTimersByTime(SILENCE_MS);

  expect(statuses).toEqual([true, false]);
  expect(FakeSocket.all.at(-1)).not.toBe(fresh);
});

it('leaves a hidden page whose socket goes silent to the wake', () => {
  const { statuses, visibility } = openPage();

  visibility.visibilityState = 'hidden';
  visibility.dispatchEvent(new Event('visibilitychange'));
  vi.advanceTimersByTime(SILENCE_MS * 3);
  expect(statuses).toEqual([true]);
  expect(FakeSocket.all).toHaveLength(1);

  visibility.visibilityState = 'visible';
  visibility.dispatchEvent(new Event('visibilitychange'));
  expect(FakeSocket.all).toHaveLength(2);
});

it('keeps trying under 2 seconds apart for a whole minute while every try fails', () => {
  const { statuses } = openPage();

  const droppedAt = Date.now();
  FakeSocket.all[0]!.closed();
  expect(statuses).toEqual([true, false]);
  const starts = [droppedAt];
  let seen = FakeSocket.all.length;
  for (let elapsed = 0; elapsed < 60_000; elapsed += 10) {
    vi.advanceTimersByTime(10);
    // Every try is refused as soon as it starts, as a server out of reach refuses it.
    for (const socket of FakeSocket.all.slice(seen)) {
      starts.push(Date.now());
      socket.closed();
    }
    seen = FakeSocket.all.length;
  }
  // No try follows a failed one at once.
  for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(250);
  starts.push(Date.now());

  // A client that gave up after any number of tries leaves a gap of over 2 seconds at the end.
  expect(starts.length).toBeGreaterThan(30);
  for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeLessThan(2000);
});

const HELLO: DeviceHello = { kind: 'hello', client: 'phone', name: 'Keys', battery: 50, dismissed: [] };

it('introduces the device on every socket it opens, the one after a drop included', () => {
  openPage({ hello: () => HELLO }, 'waits');
  connection.introduce(HELLO);
  expect(FakeSocket.all[0]!.sent).toEqual([]);

  FakeSocket.all[0]!.accept();
  FakeSocket.all[0]!.closed();
  vi.advanceTimersByTime(250);
  FakeSocket.all[1]!.accept();

  expect(FakeSocket.all.map((socket) => socket.sent.map((data) => JSON.parse(data) as unknown))).toEqual([[HELLO], [HELLO]]);
});

it('sends a changed hello at once on the open socket', () => {
  openPage({ hello: () => HELLO }, 'opens');

  connection.introduce({ ...HELLO, name: 'Keys 2' });

  expect(FakeSocket.all[0]!.sent.map((data) => (JSON.parse(data) as DeviceHello).name)).toEqual(['Keys', 'Keys 2']);
});

it('opens the next socket with the newest hello, and sends nothing on the open one, as a Dismiss leaves it', () => {
  let hello = HELLO;
  openPage({ hello: () => hello }, 'opens');

  hello = { ...HELLO, dismissed: ['m1'] };
  FakeSocket.all[0]!.closed();
  vi.advanceTimersByTime(250);
  FakeSocket.all[1]!.accept();

  expect(FakeSocket.all.map((socket) => socket.sent.map((data) => (JSON.parse(data) as DeviceHello).dismissed))).toEqual([[[]], [['m1']]]);
});

it('reloads the page on a reload frame, and never reads it as a snapshot', () => {
  const snapshots: unknown[] = [];
  let reloads = 0;
  openPage({ onSnapshot: (snapshot) => snapshots.push(snapshot), onReload: () => (reloads += 1) }, 'opens');

  FakeSocket.all[0]!.deliver(RELOAD);

  expect(reloads).toBe(1);
  expect(snapshots).toEqual([]);
});

it('reloads on a reload frame that reaches the socket a wake is replacing, before the fresh socket opens', () => {
  let reloads = 0;
  const { socket: first, visibility } = openPage({ onReload: () => (reloads += 1) });

  visibility.wake();
  expect(FakeSocket.all).toHaveLength(2);
  expect(first.readyState).toBe(FakeSocket.OPEN);
  first.deliver(RELOAD);

  expect(reloads).toBe(1);
});

it('hands a message frame, and the frame that clears it, to the page, and never reads either as a snapshot', () => {
  const snapshots: unknown[] = [];
  const messages: unknown[] = [];
  openPage({ onSnapshot: (snapshot) => snapshots.push(snapshot), onMessage: (message) => messages.push(message) }, 'opens');

  FakeSocket.all[0]!.deliver(messageFrame({ id: 'm1', text: 'Repeat chorus' }));
  FakeSocket.all[0]!.deliver(messageFrame(null));

  expect(messages).toEqual([{ id: 'm1', text: 'Repeat chorus' }, null]);
  expect(snapshots).toEqual([]);
});

// The hub answers the fresh socket's hello with the active message, so the page loses nothing by
// leaving the old one's, which may be older than the fresh socket's.
it('reads no message from the socket a wake is replacing', () => {
  const messages: unknown[] = [];
  const { socket: first, visibility } = openPage({ onMessage: (message) => messages.push(message) });

  visibility.wake();
  FakeSocket.all[1]!.accept();
  FakeSocket.all[1]!.deliver(messageFrame(null));
  first.deliver(messageFrame({ id: 'm1', text: 'Repeat chorus' }));

  expect(messages).toEqual([null]);
});
