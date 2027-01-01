import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountSync, type MountedSync, type PeerPresence, type SyncOptions } from '../src';
import { annotation, createAnnotator, createBus, createDrivenTransport } from './fixtures';

describe('presence', () => {

  const mounted: MountedSync[] = [];

  let bus: ReturnType<typeof createBus>;

  const mount = (peerId: string, opts: SyncOptions = {}, anno = createAnnotator()) => {
    const sync = mountSync(anno, bus.connect(), { peerId, heartbeatInterval: 0, ...opts });
    mounted.push(sync);
    return sync;
  }

  const observe = (sync: MountedSync) => {
    const onChange = vi.fn<(peers: PeerPresence[]) => void>();
    const stop = sync.presence.subscribe(onChange);
    return { onChange, peers: () => onChange.mock.lastCall![0], stop };
  }

  beforeEach(() => { bus = createBus(); });

  afterEach(() => {
    mounted.splice(0).forEach(sync => sync.destroy());
    vi.useRealTimers();
  });

  it('shares state with other peers, but does not report it back to the sender', () => {
    const [a, b] = [mount('a'), mount('b')];
    const [fromA, fromB] = [observe(a), observe(b)];
    expect(fromB.peers()).toEqual([]);

    a.presence.publish({ selected: ['1'] });
    expect(fromB.peers()).toEqual([{ peerId: 'a', state: { selected: ['1'] } }]);
    expect(fromA.onChange).toHaveBeenCalledTimes(1);

    // No change
    a.presence.publish({ selected: ['1'] });
    expect(fromB.onChange).toHaveBeenCalledTimes(2);

    a.presence.publish(undefined);
    expect(fromB.peers()).toEqual([]);

    fromB.stop();
    a.presence.publish({ selected: ['2'] });
    expect(fromB.onChange).toHaveBeenCalledTimes(3);
  });

  it('brings late joiners up to date', () => {
    const a = mount('a');
    a.presence.publish('from a');

    expect(observe(mount('b')).peers()).toEqual([{ peerId: 'a', state: 'from a' }]);
  });

  it('forgets peers that leave, and all peers on destroy', () => {
    const [a, b, c] = [mount('a'), mount('b'), mount('c')];
    a.presence.publish('from a');
    b.presence.publish('from b');

    const { onChange, peers } = observe(c);
    expect(peers()).toHaveLength(2);

    a.destroy();
    expect(peers()).toEqual([{ peerId: 'b', state: 'from b' }]);

    c.destroy();
    expect(peers()).toEqual([]);

    onChange.mockClear();
    b.presence.publish('changed');
    expect(onChange).not.toHaveBeenCalled();
    expect(() => c.presence.publish('ignored')).not.toThrow();
  });

  it('times out silent peers, and repairs missed messages with the next heartbeat', () => {
    vi.useFakeTimers();

    const driven = createDrivenTransport();
    const sync = mountSync(createAnnotator(), driven.transport, { peerId: 'me', heartbeatInterval: 1000 });
    mounted.push(sync);

    const { peers } = observe(sync);
    driven.receive({ type: 'heartbeat', peerId: 'a', drafts: [], presence: 1 });
    expect(peers()).toEqual([{ peerId: 'a', state: 1 }]);

    vi.advanceTimersByTime(5000);
    expect(peers()).toEqual([]);

    driven.receive({ type: 'heartbeat', peerId: 'a', drafts: [], presence: 2 });
    expect(peers()).toEqual([{ peerId: 'a', state: 2 }]);

    // E.g. an older version, or presence was turned off
    driven.receive({ type: 'heartbeat', peerId: 'a', drafts: [] });
    expect(peers()).toEqual([]);

    sync.presence.publish('mine');
    vi.advanceTimersByTime(1000);
    expect(driven.lastOfType('heartbeat')!.presence).toBe('mine');
  });

  it('delivers annotations before the presence state that refers to them', () => {
    const [annoA, annoB] = [createAnnotator(), createAnnotator()];
    const a = mount('a', {}, annoA);
    const b = mount('b', {}, annoB);

    const exists: boolean[] = [];
    b.presence.subscribe(peers => peers.forEach(({ state }) =>
      exists.push(Boolean(annoB.store.getAnnotation(state as string)))));

    annoA.store.addAnnotation(annotation('a1'));
    a.presence.publish('a1');
    expect(exists).toEqual([true]);

    const late = createAnnotator();
    mount('c', {}, late).presence.subscribe(peers => peers.forEach(({ state }) =>
      exists.push(Boolean(late.store.getAnnotation(state as string)))));
    expect(exists).toEqual([true, true]);
  });

});
