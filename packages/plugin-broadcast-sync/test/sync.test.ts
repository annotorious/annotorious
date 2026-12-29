import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUndoStack, Origin } from '@annotorious/core';
import { mountSync, type MountedSync } from '../src/sync';
import {
  annotation,
  createAnnotator,
  createBus,
  createDrivenTransport,
  draftInput,
  recordOrigins,
  runtimeDraft
} from './fixtures';

describe('mountSync', () => {

  let anno: ReturnType<typeof createAnnotator>;
  let transport: ReturnType<typeof createDrivenTransport>;
  let sync: MountedSync;

  beforeEach(() => {
    anno = createAnnotator();
    transport = createDrivenTransport();
    sync = mountSync(anno, transport.transport, { peerId: 'me', heartbeatInterval: 0 });
  });

  afterEach(() => sync.destroy());

  describe('mounting', () => {

    it('sends hello on mount', () => {
      expect(transport.sent).toEqual([{ v: 1, peerId: 'me', type: 'hello' }]);
    });

    it('generates a peer ID if none is given', () => {
      const other = mountSync(createAnnotator(), createDrivenTransport().transport, { heartbeatInterval: 0 });
      expect(other.peerId).toMatch(/^[0-9a-f-]{36}$/);
      other.destroy();
    });

  });

  describe('outbound annotation changes', () => {

    beforeEach(() => transport.clear());

    it('broadcasts a local create as an upsert', () => {
      anno.store.addAnnotation(annotation('a1'));

      const message = transport.lastOfType('changes')!;
      expect(message.peerId).toBe('me');
      expect(message.changes.annotations.upserted.map(a => a.id)).toEqual(['a1']);
    });

    it('broadcasts a local update with the new value', () => {
      anno.store.addAnnotation(annotation('a1'));
      anno.store.updateAnnotation(annotation('a1', 'changed'));

      const message = transport.lastOfType('changes')!;
      expect(message.changes.annotations.upserted[0]!.bodies[0]!.value).toBe('changed');
    });

    it('broadcasts a local delete', () => {
      anno.store.addAnnotation(annotation('a1'));
      anno.store.deleteAnnotation('a1');

      expect(transport.lastOfType('changes')!.changes.annotations.deleted).toEqual(['a1']);
    });

    it('broadcasts clear() as a single message', () => {
      anno.store.upsertAnnotations([annotation('a1'), annotation('a2'), annotation('a3')]);
      transport.clear();

      anno.store.clear();

      expect(transport.sent).toHaveLength(1);
      expect(transport.lastOfType('changes')!.changes.annotations.deleted).toEqual(['a1', 'a2', 'a3']);
    });

    it('does not broadcast REMOTE or SILENT writes', () => {
      anno.store.addAnnotation(annotation('a1'), Origin.REMOTE);
      anno.store.addAnnotation(annotation('a2'), Origin.SILENT);

      expect(transport.sent).toHaveLength(0);
    });

  });

  describe('outbound draft changes', () => {

    beforeEach(() => transport.clear());

    it('broadcasts started and updated drafts as upserts', () => {
      const draft = anno.store.startDraft(draftInput('d1'));
      anno.store.updateDraft({ ...draft, target: { ...draft.target, selector: { x: 5, y: 0 } } });

      const upserts = transport.sentOfType('changes').map(m => m.changes.drafts.upserted[0]);
      expect(upserts.map(d => d!.draftId)).toEqual(['d1', 'd1']);
      expect(upserts[1]!.target.selector).toEqual({ x: 5, y: 0 });
    });

    it('broadcasts draft completion', () => {
      anno.store.startDraft(draftInput('d1'));
      anno.store.completeDraft('d1');

      expect(transport.lastOfType('changes')!.changes.drafts.completed).toEqual(['d1']);
    });

    it('broadcasts a promotion once, carrying the annotation, not as a separate upsert', () => {
      anno.store.startDraft(draftInput('d1'));
      transport.clear();

      const created = anno.store.promoteDraft('d1');

      expect(transport.sent).toHaveLength(1);
      const { changes } = transport.lastOfType('changes')!;
      expect(changes.annotations.upserted).toEqual([]);
      expect(changes.drafts.promoted).toEqual([{ draftId: 'd1', annotation: created }]);
    });

    it('broadcasts cancellation of own drafts', () => {
      anno.store.startDraft(draftInput('d1'));
      anno.store.cancelDraft('d1');

      expect(transport.lastOfType('changes')!.changes.drafts.canceled).toEqual(['d1']);
    });

    it('does not broadcast local cancellation of other peers\' drafts', () => {
      transport.receive({ type: 'changes', peerId: 'other', changes: {
        annotations: { upserted: [], deleted: [] },
        drafts: { upserted: [runtimeDraft('theirs')], completed: [], canceled: [], promoted: [] }
      }});
      anno.store.startDraft(draftInput('mine'));
      transport.clear();

      anno.store.cancelDrafts();

      expect(transport.lastOfType('changes')!.changes.drafts.canceled).toEqual(['mine']);
    });

    it('sends nothing when local clear() only removes other peers\' drafts', () => {
      transport.receive({ type: 'changes', peerId: 'other', changes: {
        annotations: { upserted: [], deleted: [] },
        drafts: { upserted: [runtimeDraft('theirs')], completed: [], canceled: [], promoted: [] }
      }});
      transport.clear();

      anno.store.clear();

      expect(transport.sent).toHaveLength(0);
    });

  });

  describe('inbound changes', () => {

    const changes = (overrides: {
      upserted?: ReturnType<typeof annotation>[],
      deleted?: string[],
      drafts?: ReturnType<typeof runtimeDraft>[],
      completed?: string[],
      canceled?: string[],
      promoted?: { draftId: string, annotation: ReturnType<typeof annotation> }[]
    }) => ({
      annotations: { upserted: overrides.upserted ?? [], deleted: overrides.deleted ?? [] },
      drafts: {
        upserted: overrides.drafts ?? [],
        completed: overrides.completed ?? [],
        canceled: overrides.canceled ?? [],
        promoted: overrides.promoted ?? []
      }
    });

    it('applies remote upserts and deletes with Origin.REMOTE, without echoing', () => {
      const origins = recordOrigins(anno.store);
      transport.clear();

      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ upserted: [annotation('a1'), annotation('a2')] }) });
      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ deleted: ['a1'] }) });

      expect(anno.store.getAnnotations().map(a => a.id)).toEqual(['a2']);
      expect(origins).toEqual([Origin.REMOTE, Origin.REMOTE]);
      expect(transport.sent).toHaveLength(0);
    });

    it('updates existing annotations', () => {
      anno.store.addAnnotation(annotation('a1'), Origin.REMOTE);

      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ upserted: [annotation('a1', 'changed')] }) });

      expect(anno.store.getAnnotation('a1')!.bodies[0]!.value).toBe('changed');
    });

    it('skips upserts identical to the local state', () => {
      anno.store.addAnnotation(annotation('a1'), Origin.REMOTE);
      const origins = recordOrigins(anno.store);

      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ upserted: [annotation('a1')] }) });

      expect(origins).toEqual([]);
    });

    it('ignores deletes of unknown annotations', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ deleted: ['nope'] }) });

      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('mirrors a remote draft under its own draftId', () => {
      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ drafts: [runtimeDraft('d1')] }) });
      expect(anno.store.getDraft('d1')).toEqual(runtimeDraft('d1'));

      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ drafts: [runtimeDraft('d1', 9)] }) });
      expect(anno.store.getDraft('d1')!.target.selector).toEqual({ x: 9, y: 0 });
    });

    it('completes and cancels mirrored drafts', () => {
      const origins = recordOrigins(anno.store);

      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ drafts: [runtimeDraft('d1')] }) });
      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ completed: ['d1'] }) });
      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ canceled: ['d1'] }) });

      expect(anno.store.getDraft('d1')).toBeUndefined();
      expect(origins).toEqual([Origin.REMOTE, Origin.REMOTE, Origin.REMOTE]);
    });

    it('promotes a mirrored draft to the received annotation', () => {
      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ drafts: [runtimeDraft('d1')] }) });

      let promotedEvent: unknown;
      anno.store.observe(event => { promotedEvent = event.changes.drafts.promoted; });

      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ promoted: [{ draftId: 'd1', annotation: annotation('a1') }] }) });

      expect(anno.store.getDraft('d1')).toBeUndefined();
      expect(anno.store.getAnnotation('a1')).toEqual(annotation('a1'));
      expect(promotedEvent).toEqual([{ draft: runtimeDraft('d1'), annotationId: 'a1' }]);
    });

    it('falls back to an upsert when promoting a draft that never arrived', () => {
      transport.receive({ type: 'changes', peerId: 'other', changes: changes({ promoted: [{ draftId: 'unknown', annotation: annotation('a1') }] }) });

      expect(anno.store.getAnnotation('a1')).toEqual(annotation('a1'));
    });

    it('ignores messages with its own peer ID', () => {
      transport.receive({ type: 'changes', peerId: 'me', changes: changes({ upserted: [annotation('a1')] }) });
      expect(anno.store.getAnnotations()).toHaveLength(0);
    });

    it('ignores messages with a different protocol version', () => {
      transport.receive({ v: 2, type: 'changes', peerId: 'other', changes: changes({ upserted: [annotation('a1')] }) });
      expect(anno.store.getAnnotations()).toHaveLength(0);
    });

  });

  describe('hello and snapshot', () => {

    it('replies to hello with a snapshot addressed to the sender, with own drafts only', () => {
      anno.store.addAnnotation(annotation('a1'));
      anno.store.startDraft(draftInput('mine'));
      transport.receive({ type: 'changes', peerId: 'other', changes: {
        annotations: { upserted: [], deleted: [] },
        drafts: { upserted: [runtimeDraft('theirs')], completed: [], canceled: [], promoted: [] }
      }});
      transport.clear();

      transport.receive({ type: 'hello', peerId: 'newcomer' });

      const snapshot = transport.lastOfType('snapshot')!;
      expect(snapshot.to).toBe('newcomer');
      expect(snapshot.annotations.map(a => a.id)).toEqual(['a1']);
      expect(snapshot.drafts.map(d => d.draftId)).toEqual(['mine']);
    });

    it('applies a snapshot addressed to it', () => {
      transport.receive({ type: 'snapshot', peerId: 'other', to: 'me', annotations: [annotation('a1')], drafts: [runtimeDraft('d1')] });

      expect(anno.store.getAnnotation('a1')).toBeDefined();
      expect(anno.store.getDraft('d1')).toBeDefined();
    });

    it('ignores a snapshot addressed to another peer', () => {
      transport.receive({ type: 'snapshot', peerId: 'other', to: 'someone-else', annotations: [annotation('a1')], drafts: [] });

      expect(anno.store.getAnnotations()).toHaveLength(0);
    });

  });

  describe('goodbye and destroy', () => {

    it('removes only the departing peer\'s drafts on goodbye', () => {
      transport.receive({ type: 'snapshot', peerId: 'p1', to: 'me', annotations: [], drafts: [runtimeDraft('d1')] });
      transport.receive({ type: 'snapshot', peerId: 'p2', to: 'me', annotations: [], drafts: [runtimeDraft('d2')] });
      anno.store.startDraft(draftInput('mine'));

      transport.receive({ type: 'goodbye', peerId: 'p1' });

      expect(anno.store.getDrafts().map(d => d.draftId)).toEqual(['d2', 'mine']);
    });

    it('sends goodbye on destroy', () => {
      sync.destroy();
      expect(transport.lastOfType('goodbye')).toEqual({ v: 1, peerId: 'me', type: 'goodbye' });
    });

    it('removes other peers\' drafts, but keeps own drafts on destroy', () => {
      transport.receive({ type: 'snapshot', peerId: 'p1', to: 'me', annotations: [], drafts: [runtimeDraft('d1')] });
      anno.store.startDraft(draftInput('mine'));

      sync.destroy();

      expect(anno.store.getDrafts().map(d => d.draftId)).toEqual(['mine']);
    });

    it('stops sending and receiving after destroy', () => {
      sync.destroy();
      transport.clear();

      anno.store.addAnnotation(annotation('local'));
      transport.receive({ type: 'changes', peerId: 'other', changes: {
        annotations: { upserted: [annotation('remote')], deleted: [] },
        drafts: { upserted: [], completed: [], canceled: [], promoted: [] }
      }});

      expect(transport.sent).toHaveLength(0);
      expect(anno.store.getAnnotation('remote')).toBeUndefined();
    });

    it('is idempotent', () => {
      sync.destroy();
      sync.destroy();
      expect(transport.sentOfType('goodbye')).toHaveLength(1);
    });

  });

});

describe('mountSync heartbeat', () => {

  let anno: ReturnType<typeof createAnnotator>;
  let transport: ReturnType<typeof createDrivenTransport>;
  let sync: MountedSync;

  beforeEach(() => {
    vi.useFakeTimers();
    anno = createAnnotator();
    transport = createDrivenTransport();
    sync = mountSync(anno, transport.transport, { peerId: 'me', heartbeatInterval: 1000, peerTimeout: 3000 });
  });

  afterEach(() => {
    sync.destroy();
    vi.useRealTimers();
  });

  it('sends heartbeats with own drafts', () => {
    anno.store.startDraft(draftInput('mine'));
    transport.receive({ type: 'snapshot', peerId: 'other', to: 'me', annotations: [], drafts: [runtimeDraft('theirs')] });

    vi.advanceTimersByTime(1000);

    expect(transport.lastOfType('heartbeat')!.drafts.map(d => d.draftId)).toEqual(['mine']);
  });

  it('removes drafts of a peer that went silent', () => {
    transport.receive({ type: 'snapshot', peerId: 'other', to: 'me', annotations: [], drafts: [runtimeDraft('theirs')] });

    vi.advanceTimersByTime(3000);
    expect(anno.store.getDraft('theirs')).toBeDefined();

    vi.advanceTimersByTime(1000);
    expect(anno.store.getDraft('theirs')).toBeUndefined();
  });

  it('keeps drafts of a peer that keeps sending heartbeats', () => {
    transport.receive({ type: 'snapshot', peerId: 'other', to: 'me', annotations: [], drafts: [runtimeDraft('theirs')] });

    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(1000);
      transport.receive({ type: 'heartbeat', peerId: 'other', drafts: [runtimeDraft('theirs')] });
    }

    expect(anno.store.getDraft('theirs')).toBeDefined();
  });

  it('reconciles drafts from heartbeats: adds missing, removes stale', () => {
    transport.receive({ type: 'snapshot', peerId: 'other', to: 'me', annotations: [], drafts: [runtimeDraft('stale')] });

    transport.receive({ type: 'heartbeat', peerId: 'other', drafts: [runtimeDraft('missed')] });

    expect(anno.store.getDraft('stale')).toBeUndefined();
    expect(anno.store.getDraft('missed')).toBeDefined();
  });

  it('restores a timed-out peer\'s drafts when it reappears', () => {
    transport.receive({ type: 'snapshot', peerId: 'other', to: 'me', annotations: [], drafts: [runtimeDraft('theirs')] });
    vi.advanceTimersByTime(5000);
    expect(anno.store.getDraft('theirs')).toBeUndefined();

    transport.receive({ type: 'heartbeat', peerId: 'other', drafts: [runtimeDraft('theirs')] });
    expect(anno.store.getDraft('theirs')).toBeDefined();
  });

  it('stops heartbeats on destroy', () => {
    sync.destroy();
    transport.clear();

    vi.advanceTimersByTime(10000);
    expect(transport.sent).toHaveLength(0);
  });

});

describe('mountSync with multiple peers', () => {

  const mounted: MountedSync[] = [];

  const peers = (count: number) => {
    const bus = createBus();
    return Array.from({ length: count }, (_, i) => {
      const anno = createAnnotator();
      mounted.push(mountSync(anno, bus.connect(), { peerId: `p${i}`, heartbeatInterval: 0 }));
      return anno;
    });
  }

  afterEach(() => mounted.splice(0).forEach(s => s.destroy()));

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

  it('removes a peer\'s drafts everywhere when it is destroyed', () => {
    const [a, b, c] = peers(3);

    a!.store.startDraft(draftInput('d1'));
    expect(c!.store.getDraft('d1')).toBeDefined();

    mounted[0]!.destroy();

    expect(b!.store.getDraft('d1')).toBeUndefined();
    expect(c!.store.getDraft('d1')).toBeUndefined();
  });

});
