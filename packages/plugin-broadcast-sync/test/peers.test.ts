import { afterEach, describe, expect, it } from 'vitest';
import { createUndoStack } from '@annotorious/core';
import { mountBroadcastSync, mountSync, type MountedSync } from '../src';
import { annotation, createAnnotator, createBus, draftInput } from './helpers';

describe('multiple peers', () => {

  const mounted: MountedSync[] = [];

  const peers = (count: number) => {
    const bus = createBus();
    return Array.from({ length: count }, (_, i) => {
      const anno = createAnnotator();
      mounted.push(mountSync(anno, bus.connect(), { peerId: `p${i}`, heartbeatInterval: 0 }));
      return anno;
    });
  }

  afterEach(() => mounted.splice(0).forEach(s => s.unmount()));

  it('propagates create, update and delete to all peers', () => {
    const [a, b, c] = peers(3);

    a!.store.addAnnotation(annotation('a1'));
    expect(b!.store.getAnnotation('a1')).toEqual(annotation('a1'));
    expect(c!.store.getAnnotation('a1')).toEqual(annotation('a1'));

    b!.store.updateAnnotation(annotation('a1', 'changed'));
    expect(a!.store.getAnnotation('a1')!.bodies[0]!.value).toBe('changed');
    expect(c!.store.getAnnotation('a1')!.bodies[0]!.value).toBe('changed');

    c!.store.deleteAnnotation('a1');
    expect(a!.store.getAnnotations()).toHaveLength(0);
    expect(b!.store.getAnnotations()).toHaveLength(0);
  });

  it('lets a late joiner catch up on annotations and in-progress drafts', () => {
    const bus = createBus();

    const a = createAnnotator();
    a.store.addAnnotation(annotation('a1'));
    mounted.push(mountSync(a, bus.connect(), { peerId: 'a', heartbeatInterval: 0 }));
    a.store.startDraft(draftInput('drawing'));

    const b = createAnnotator();
    mounted.push(mountSync(b, bus.connect(), { peerId: 'b', heartbeatInterval: 0 }));

    expect(b.store.getAnnotation('a1')).toEqual(annotation('a1'));
    expect(b.store.getDraft('drawing')).toBeDefined();
  });

  it('runs a full drawing lifecycle across peers', () => {
    const [a, b] = peers(2);

    const draft = a!.store.startDraft(draftInput('d1'));
    expect(b!.store.getDraft('d1')).toEqual(draft);

    a!.store.updateDraft({ ...draft, target: { ...draft.target, selector: { x: 42, y: 0 } } });
    expect(b!.store.getDraft('d1')!.target.selector).toEqual({ x: 42, y: 0 });

    a!.store.completeDraft('d1');
    const created = a!.store.promoteDraft('d1');

    expect(b!.store.getDraft('d1')).toBeUndefined();
    expect(b!.store.getAnnotation(created.id)).toEqual(created);
  });

  it('propagates local undo and redo', () => {
    const [a, b] = peers(2);
    const undoStack = createUndoStack(a!.store);

    a!.store.addAnnotation(annotation('a1'));
    undoStack.undo();
    expect(b!.store.getAnnotation('a1')).toBeUndefined();

    undoStack.redo();
    expect(b!.store.getAnnotation('a1')).toBeDefined();

    undoStack.destroy();
  });

  it('keeps remote changes out of the local undo history', () => {
    const [a, b] = peers(2);
    const undoStack = createUndoStack(b!.store);

    a!.store.addAnnotation(annotation('a1'));
    expect(undoStack.canUndo()).toBe(false);

    undoStack.destroy();
  });

  it('propagates clear() to all peers, without aborting their drawing', () => {
    const [a, b] = peers(2);

    a!.store.addAnnotation(annotation('a1'));
    b!.store.startDraft(draftInput('b-drawing'));

    a!.store.clear();

    expect(b!.store.getAnnotations()).toHaveLength(0);
    expect(b!.store.getDraft('b-drawing')).toBeDefined();
  });

  it('removes a peer\'s drafts everywhere when it unmounts', () => {
    const [a, b, c] = peers(3);

    a!.store.startDraft(draftInput('d1'));
    expect(c!.store.getDraft('d1')).toBeDefined();

    mounted[0]!.unmount();

    expect(b!.store.getDraft('d1')).toBeUndefined();
    expect(c!.store.getDraft('d1')).toBeUndefined();
  });

});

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
