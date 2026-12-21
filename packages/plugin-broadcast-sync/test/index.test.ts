import { describe, expect, it } from 'vitest';
import { mountBroadcastSync } from '../src';
import { annotation, createAnnotator, draftInput } from './fixtures';

describe('mountBroadcastSync', () => {

  const nextTick = () => new Promise(resolve => setTimeout(resolve, 20));

  it('syncs over a real BroadcastChannel', async () => {
    const channel = `test-${crypto.randomUUID()}`;

    const a = createAnnotator();
    const b = createAnnotator();

    const syncA = mountBroadcastSync(a, { channel, heartbeatInterval: 0 });
    const syncB = mountBroadcastSync(b, { channel, heartbeatInterval: 0 });

    a.store.addAnnotation(annotation('a1'));
    await nextTick();
    expect(b.store.getAnnotation('a1')).toEqual(annotation('a1'));

    b.store.startDraft(draftInput('d1'));
    await nextTick();
    expect(a.store.getDraft('d1')).toBeDefined();

    syncB.unmount();
    await nextTick();
    expect(a.store.getDraft('d1')).toBeUndefined();

    syncA.unmount();
  });

  it('does not sync across channels', async () => {
    const a = createAnnotator();
    const b = createAnnotator();

    const syncA = mountBroadcastSync(a, { channel: `test-${crypto.randomUUID()}`, heartbeatInterval: 0 });
    const syncB = mountBroadcastSync(b, { channel: `test-${crypto.randomUUID()}`, heartbeatInterval: 0 });

    a.store.addAnnotation(annotation('a1'));
    await nextTick();
    expect(b.store.getAnnotations()).toHaveLength(0);

    syncA.unmount();
    syncB.unmount();
  });

});
