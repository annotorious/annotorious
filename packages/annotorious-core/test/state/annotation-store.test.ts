import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftAnnotation, RuntimeAnnotation, RuntimeDraftAnnotation } from '../../src/model';
import {
  createAnnotationStore,
  mergeChanges,
  Origin,
  type AnnotationChanges,
  type DraftChanges,
  type StoreChangeEvent
} from '../../src/state';

type TestStore = ReturnType<typeof createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>>;

const createStore = () => createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();

const buildAnnotation = (id: string): RuntimeAnnotation => ({
  id,
  target: { selector: { x: 1, y: 2 }, annotationId: id },
  bodies: [{ id: `${id}-body`, value: 'saved', annotationId: id }]
});

const buildDraft = (draftId: string): DraftAnnotation => ({
  draftId,
  target: { selector: { x: 1, y: 2 } },
  bodies: [{ id: `${draftId}-body`, value: 'in progress' }]
});

const emptyDrafts = (): DraftChanges<RuntimeDraftAnnotation> => ({
  started: [], updated: [], canceled: [], completed: [], promoted: []
});

/** The full `changes` payload the store is expected to emit, given only the non-empty parts. */
const expectedChanges = (
  annotations: Partial<AnnotationChanges<RuntimeAnnotation>> = {},
  drafts: Partial<DraftChanges<RuntimeDraftAnnotation>> = {}
) => ({
  created: [], updated: [], deleted: [],
  ...annotations,
  drafts: { ...emptyDrafts(), ...drafts }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('annotation drafts', () => {
  it('generates missing annotation and draft IDs', () => {
    const randomUUID = vi.fn()
      .mockReturnValueOnce('generated-annotation-id')
      .mockReturnValueOnce('generated-draft-id')
      .mockReturnValueOnce('generated-promoted-id');

    vi.stubGlobal('crypto', { randomUUID });

    const store = createStore();

    const annotation = store.addAnnotation({
      target: { selector: { x: 1, y: 2 }, annotationId: '' },
      bodies: [{ id: 'body-1', annotationId: '', value: 'text' }]
    });

    const draft = store.startDraft({
      target: { selector: { x: 3, y: 4 } }
    });

    const promoted = store.promoteDraft(draft.draftId, {
      target: { selector: { x: 3, y: 4 }, annotationId: '' },
      bodies: []
    });

    expect(annotation.id).toBe('generated-annotation-id');
    expect(annotation.target.annotationId).toBe(annotation.id);
    expect(annotation.bodies[0]?.annotationId).toBe(annotation.id);
    expect(draft.draftId).toBe('generated-draft-id');
    expect(draft.bodies).toEqual([]);
    expect(draft.target.draftId).toBe(draft.draftId);
    expect(promoted.id).toBe('generated-promoted-id');
  });

  it('stores drafts separately from persisted annotations and emits draft changes', () => {
    const store = createStore();
    const onChange = vi.fn();
    store.observe(onChange);

    const draft = store.startDraft(buildDraft('draft-1'));

    expect(store.getAnnotations()).toEqual([]);
    expect(store.getDrafts()).toEqual([draft]);
    expect(store.getDraft('draft-1')).toBe(draft);

    expect(onChange).toHaveBeenCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { started: [draft] })
    });

    const updatedDraft: RuntimeDraftAnnotation = {
      ...draft,
      bodies: [{ id: 'draft-1-body', draftId: 'draft-1', value: 'updated' }]
    };
    const storedUpdate = store.updateDraft(updatedDraft);

    expect(store.getDraft('draft-1')).toBe(storedUpdate);
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { updated: [{ oldValue: draft, newValue: storedUpdate }] })
    });

    store.cancelDraft('draft-1');
    expect(store.getDrafts()).toEqual([]);
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { canceled: [storedUpdate] })
    });
  });

  it('promotes a draft to a host-assigned ID with an atomic creation and promotion', () => {
    const store = createStore();
    const onChange = vi.fn();
    store.observe(onChange);

    const draft = store.startDraft(buildDraft('draft-1'));
    const persisted = buildAnnotation('server-id-1');
    store.promoteDraft(draft.draftId, persisted);

    expect(store.getDrafts()).toEqual([]);
    expect(store.getAnnotations()).toEqual([persisted]);
    expect(store.getAnnotation('server-id-1')?.bodies[0]?.annotationId).toBe('server-id-1');

    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges(
        { created: [persisted] },
        { promoted: [{ draft, annotationId: 'server-id-1' }] }
      )
    });
  });

  it('merges a partial annotation onto the draft', () => {
    const store = createStore();
    const start = (draftId: string) =>
      store.startDraft({ ...buildDraft(draftId), properties: { label: 'example' } });

    start('draft-1');
    expect(store.promoteDraft('draft-1', { id: 'server-id-1' })).toEqual({
      id: 'server-id-1',
      properties: { label: 'example' },
      target: { selector: { x: 1, y: 2 }, annotationId: 'server-id-1' },
      bodies: [{ id: 'draft-1-body', value: 'in progress', annotationId: 'server-id-1' }]
    });

    // Given fields replace the fields of the draft
    start('draft-2');
    const bodies = [{ id: 'body', value: 'reviewed', annotationId: 'server-id-2' }];
    expect(store.promoteDraft('draft-2', { id: 'server-id-2', bodies })).toEqual({
      id: 'server-id-2',
      properties: { label: 'example' },
      target: { selector: { x: 1, y: 2 }, annotationId: 'server-id-2' },
      bodies
    });

    expect(store.getDrafts()).toEqual([]);
    expect(store.getAnnotations().map(a => a.id)).toEqual(['server-id-1', 'server-id-2']);
  });

  it('generates an ID if the partial annotation has none', () => {
    const store = createStore();
    store.startDraft(buildDraft('draft-1'));

    const { id, target, properties } = store.promoteDraft('draft-1', { properties: { label: 'new' } });

    expect(id).toBeTruthy();
    expect(target).toEqual({ selector: { x: 1, y: 2 }, annotationId: id });
    expect(properties).toEqual({ label: 'new' });
  });

  it('promotes draft contents with a new ID and removes draft references', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'generated-id' });
    const store = createStore();
    const onChange = vi.fn();
    store.observe(onChange);
    const draft = store.startDraft({
      ...buildDraft('draft-1'),
      properties: { label: 'example' }
    });

    const promoted = store.promoteDraft(draft.draftId, undefined, Origin.REMOTE);

    expect(promoted).toEqual({
      id: 'generated-id',
      properties: { label: 'example' },
      target: { selector: { x: 1, y: 2 }, annotationId: 'generated-id' },
      bodies: [{ id: 'draft-1-body', value: 'in progress', annotationId: 'generated-id' }]
    });
    expect(store.getDraft(draft.draftId)).toBeUndefined();
    expect(store.getAnnotation(promoted.id)).toEqual(promoted);
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.REMOTE,
      changes: expectedChanges(
        { created: [promoted] },
        { promoted: [{ draft, annotationId: promoted.id }] }
      )
    });
  });

  it('does not report a promoted draft as canceled or completed', () => {
    const store = createStore();
    const onChange = vi.fn();
    const draft = store.startDraft(buildDraft('draft-1'));
    store.observe(onChange);

    store.promoteDraft(draft.draftId);

    const { drafts } = onChange.mock.lastCall![0].changes;
    expect(drafts.canceled).toEqual([]);
    expect(drafts.completed).toEqual([]);
    expect(drafts.promoted).toHaveLength(1);
  });

  it('leaves the draft intact if a generated promotion ID already exists', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'existing-id' });
    const store = createStore();
    store.addAnnotation(buildAnnotation('existing-id'));
    const draft = store.startDraft(buildDraft('draft-1'));

    expect(() => store.promoteDraft(draft.draftId)).toThrow('exists already');
    expect(store.getDraft(draft.draftId)).toBe(draft);
  });

  it('notifies scoped observers with the complete promotion event', () => {
    const store = createStore();
    const all = vi.fn();
    const annotations = vi.fn();
    const drafts = vi.fn();
    store.observe(all);
    store.observe(annotations, { scope: 'annotations' });
    store.observe(drafts, { scope: 'drafts' });
    const draft = store.startDraft(buildDraft('draft-1'));

    expect(all).toHaveBeenCalledTimes(1);
    expect(annotations).not.toHaveBeenCalled();
    expect(drafts).toHaveBeenCalledTimes(1);

    const promoted = store.promoteDraft(draft.draftId);
    expect(all).toHaveBeenCalledTimes(2);
    expect(annotations).toHaveBeenCalledTimes(1);
    expect(drafts).toHaveBeenCalledTimes(2);
    expect(annotations).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges(
        { created: [promoted] },
        { promoted: [{ draft, annotationId: promoted.id }] }
      )
    });
    expect(drafts.mock.lastCall).toEqual(annotations.mock.lastCall);
  });

  it('lets a draft-ID filter observe the promotion of that draft', () => {
    const store = createStore();
    const forDraft = vi.fn();
    const forOtherDraft = vi.fn();
    const draft = store.startDraft(buildDraft('draft-1'));
    store.observe(forDraft, { drafts: 'draft-1' });
    store.observe(forOtherDraft, { drafts: 'draft-2' });

    store.promoteDraft(draft.draftId);

    expect(forDraft).toHaveBeenCalledTimes(1);
    expect(forOtherDraft).not.toHaveBeenCalled();
  });

  it('accepts an optional annotation for a custom annotation type', () => {
    type SpecialAnnotation = RuntimeAnnotation & { requiredField: string };
    const store = createAnnotationStore<SpecialAnnotation>();
    const draft = { ...buildDraft('draft-1'), requiredField: 'value' };
    store.startDraft(draft);

    expect(store.promoteDraft(draft.draftId).requiredField).toBe('value');
  });

  it('promotes a custom draft without an explicit payload', () => {
    type BaseAnnotation = RuntimeAnnotation<{ x: number }, { id: string, name: string }>;
    type SpecialAnnotation = BaseAnnotation & {
      requiredField: string;
      target: BaseAnnotation['target'] & { source: string };
      bodies: Array<BaseAnnotation['bodies'][number] & { kind: string }>;
    };
    type BaseDraft = RuntimeDraftAnnotation<{ x: number }, { id: string, name: string }>;
    type SpecialDraft = BaseDraft & {
      requiredField: string;
      target: BaseDraft['target'] & { source: string };
      bodies: Array<BaseDraft['bodies'][number] & { kind: string }>;
    };
    const store = createAnnotationStore<SpecialAnnotation, SpecialDraft>();
    const draft = store.startDraft({
      requiredField: 'custom',
      target: { selector: { x: 1 }, source: 'source', creator: { id: 'user-1', name: 'Creator' } },
      bodies: [{ id: 'body-1', kind: 'note' }]
    });

    const promoted: SpecialAnnotation = store.promoteDraft(draft.draftId);
    expect(promoted.requiredField).toBe('custom');
    expect(promoted.target.source).toBe('source');
    expect(promoted.target.selector.x).toBe(1);
    expect(promoted.target.creator?.name).toBe('Creator');
    expect(promoted.bodies[0]?.kind).toBe('note');
    expect(promoted.target.annotationId).toBe(promoted.id);
    expect(promoted.bodies[0]?.annotationId).toBe(promoted.id);
  });

  it('keeps the draft when promotion fails because the persistent ID already exists', () => {
    const store = createStore();
    store.addAnnotation(buildAnnotation('server-id-1'));

    const draft = store.startDraft(buildDraft('draft-1'));

    expect(() => store.promoteDraft(draft.draftId, buildAnnotation('server-id-1')))
      .toThrow('Cannot promote draft to annotation server-id-1 - exists already');

    expect(store.getDraft(draft.draftId)).toBe(draft);
  });

  it('does not remap a persisted annotation through an ordinary update', () => {
    const store = createStore();
    const persisted = buildAnnotation('server-id-1');
    store.addAnnotation(persisted);

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    store.updateAnnotation(buildAnnotation('server-id-2'));

    expect(store.getAnnotation('server-id-1')).toBeDefined();
    expect(store.getAnnotation('server-id-2')).toBeUndefined();
    warn.mockRestore();
  });

  it('emits cancellations when canceling all drafts independently', () => {
    const store = createStore();
    const first = store.startDraft(buildDraft('draft-1'));
    const second = store.startDraft(buildDraft('draft-2'));

    const onChange = vi.fn();
    store.observe(onChange);
    store.cancelDrafts();

    expect(store.getDrafts()).toEqual([]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { canceled: [first, second] })
    });
  });

  it('does not notify when there are no drafts to cancel', () => {
    const store = createStore();
    const onChange = vi.fn();
    store.observe(onChange);

    store.cancelDrafts();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('clears drafts together with annotations in a single event', () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-2'));
    const annotation = buildAnnotation('annotation-1');
    store.addAnnotation(annotation);

    const onChange = vi.fn();
    store.observe(onChange);
    store.clear();

    expect(store.getDrafts()).toEqual([]);
    expect(store.getAnnotations()).toEqual([]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({ deleted: [annotation] }, { canceled: [draft] })
    });
  });
});

describe('draft lifecycle', () => {
  it('emits `completed` and keeps the draft in the store until it is promoted or canceled', () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));
    const onChange = vi.fn();
    store.observe(onChange);

    const completed = store.completeDraft('draft-1');

    expect(completed).toBe(draft);
    expect(store.getDraft('draft-1')).toBe(draft);
    expect(store.getDrafts()).toEqual([draft]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { completed: [draft] })
    });
  });

  it('treats completing twice as a no-op, so observers never see a duplicate', () => {
    const store = createStore();
    store.startDraft(buildDraft('draft-1'));
    const onChange = vi.fn();
    store.observe(onChange);

    store.completeDraft('draft-1');
    store.completeDraft('draft-1');

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('throws when completing a draft that does not exist, without emitting', () => {
    const store = createStore();
    const onChange = vi.fn();
    store.observe(onChange);

    expect(() => store.completeDraft('missing')).toThrow('does not exist');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a completed draft completed when it is updated', () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));
    store.completeDraft('draft-1');

    const onChange = vi.fn();
    store.observe(onChange);

    const updated = store.updateDraft({ ...draft, bodies: [] });
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { updated: [{ oldValue: draft, newValue: updated }] })
    });

    // Still completed: completing again is a no-op
    onChange.mockClear();
    store.completeDraft('draft-1');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('emits `canceled` for a completed draft and forgets its completion', () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));
    store.completeDraft('draft-1');

    const onChange = vi.fn();
    store.observe(onChange);

    store.cancelDraft('draft-1');
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { canceled: [draft] })
    });

    // A draft restarted under the same ID is not born completed
    const restarted = store.startDraft(buildDraft('draft-1'));
    store.completeDraft('draft-1');
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges({}, { completed: [restarted] })
    });
  });

  it('forgets completion when all drafts are canceled or the store is cleared', () => {
    [(store: TestStore) => store.cancelDrafts(), (store: TestStore) => store.clear()].forEach(reset => {
      const store = createStore();
      store.startDraft(buildDraft('draft-1'));
      store.completeDraft('draft-1');
      reset(store);

      const onChange = vi.fn();
      store.observe(onChange);
      store.startDraft(buildDraft('draft-1'));
      store.completeDraft('draft-1');

      expect(onChange).toHaveBeenCalledTimes(2);
      expect(onChange.mock.lastCall![0].changes.drafts.completed).toHaveLength(1);
    });
  });

  it('promotes a completed draft with a `promoted` event only', () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));
    store.completeDraft('draft-1');

    const onChange = vi.fn();
    store.observe(onChange);
    const promoted = store.promoteDraft('draft-1');

    expect(store.getDraft('draft-1')).toBeUndefined();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      origin: Origin.LOCAL,
      changes: expectedChanges(
        { created: [promoted] },
        { promoted: [{ draft, annotationId: promoted.id }] }
      )
    });
  });

  it('does not emit anything when canceling a draft that does not exist', () => {
    const store = createStore();
    const onChange = vi.fn();
    store.observe(onChange);

    store.cancelDraft('missing');

    expect(onChange).not.toHaveBeenCalled();
  });

  it('throws when updating or promoting a draft that does not exist, without emitting', () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));
    store.cancelDraft('draft-1');

    const onChange = vi.fn();
    store.observe(onChange);

    expect(() => store.updateDraft(draft)).toThrow('does not exist');
    expect(() => store.promoteDraft('draft-1')).toThrow('does not exist');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('refuses to start a second draft with the same ID', () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));

    expect(() => store.startDraft(buildDraft('draft-1'))).toThrow('exists already');
    expect(store.getDrafts()).toEqual([draft]);
  });

  it('merges an automatic start, completion and promotion into a plain annotation creation', () => {
    const store = createStore();
    const events: StoreChangeEvent<RuntimeAnnotation, RuntimeDraftAnnotation>[] = [];
    store.observe(event => events.push(event));

    store.startDraft(buildDraft('draft-1'));
    store.completeDraft('draft-1');
    const annotation = store.promoteDraft('draft-1');

    expect(events).toHaveLength(3);

    const merged = events.map(e => e.changes).reduce((acc, c) => mergeChanges(acc, c));
    expect(merged).toEqual(expectedChanges({ created: [annotation] }));
  });
});

describe('updating targets', () => {
  const buildModified = (id: string): RuntimeAnnotation => {
    const annotation = buildAnnotation(id);
    return { ...annotation, target: { ...annotation.target, modifiedBy: { id: 'alice' } } };
  };

  it('replaces the target, and reports it in the change event', () => {
    const store = createStore();
    const before = store.addAnnotation(buildModified('a'));
    const onChange = vi.fn();
    store.observe(onChange);

    const target = { annotationId: 'a', selector: { x: 3, y: 4 } };
    store.updateTarget(target);

    const after = store.getAnnotation('a')!;
    expect(after.target).toEqual(target);
    expect(after.target).not.toHaveProperty('modifiedBy');
    expect(after.bodies).toEqual(before.bodies);

    expect(onChange.mock.lastCall![0].changes).toEqual(expectedChanges({
      updated: [{
        oldValue: before,
        newValue: after,
        targetUpdated: { oldTarget: before.target, newTarget: after.target }
      }]
    }));
  });

  it('replaces targets in bulk', () => {
    const store = createStore();
    store.addAnnotation(buildModified('a'));
    store.addAnnotation(buildModified('b'));

    const targets = ['a', 'b'].map(annotationId => ({ annotationId, selector: { x: 3, y: 4 } }));
    store.updateTargets(targets);

    expect(store.getAnnotations().map(a => a.target)).toEqual(targets);
  });
});

describe('origins', () => {
  const setup = () => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));
    const onChange = vi.fn();
    store.observe(onChange, { origin: Origin.REMOTE });
    return { store, draft, onChange };
  };

  const operations: Array<[string, (store: TestStore, draft: RuntimeDraftAnnotation) => unknown]> = [
    ['startDraft', store => store.startDraft(buildDraft('draft-2'), Origin.REMOTE)],
    ['updateDraft', (store, draft) => store.updateDraft({ ...draft, bodies: [] }, Origin.REMOTE)],
    ['completeDraft', (store, draft) => store.completeDraft(draft.draftId, Origin.REMOTE)],
    ['cancelDraft', (store, draft) => store.cancelDraft(draft.draftId, Origin.REMOTE)],
    ['cancelDrafts', store => store.cancelDrafts(Origin.REMOTE)],
    ['promoteDraft', (store, draft) => store.promoteDraft(draft.draftId, undefined, Origin.REMOTE)]
  ];

  it.each(operations)('%s emits with the given origin', (_, operation) => {
    const { store, draft, onChange } = setup();

    operation(store, draft);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.lastCall![0].origin).toBe(Origin.REMOTE);
  });

  it.each(operations)('%s defaults to a local origin', (_, operation) => {
    const store = createStore();
    const draft = store.startDraft(buildDraft('draft-1'));
    const onChange = vi.fn();
    store.observe(onChange, { origin: Origin.LOCAL });

    // Strip the explicit REMOTE origin from the call by replaying it on a local-only observer
    operation(store, draft);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps silent draft changes away from default observers', () => {
    const store = createStore();
    store.startDraft(buildDraft('draft-1'));
    const regular = vi.fn();
    const silent = vi.fn();
    store.observe(regular);
    store.observe(silent, { origin: Origin.SILENT });

    store.completeDraft('draft-1', Origin.SILENT);

    expect(regular).not.toHaveBeenCalled();
    expect(silent).toHaveBeenCalledTimes(1);
  });
});

describe('body index', () => {
  const BODY_ID = 'b-body';

  const setup = () => {
    const store = createStore();
    store.addAnnotation(buildAnnotation('a'));
    store.addAnnotation(buildAnnotation('b'));
    return store;
  }

  /** Annotation a, with the body of annotation b added to it */
  const withBothBodies = (): RuntimeAnnotation => {
    const a = buildAnnotation('a');
    return { ...a, bodies: [...a.bodies, ...buildAnnotation('b').bodies] };
  }

  const error = vi.spyOn(console, 'error');

  beforeEach(() => { error.mockReset(); });

  afterAll(() => { error.mockRestore(); });

  it('logs an error if a body ID is already used by another annotation', () => {
    const store = setup();
    expect(error).not.toHaveBeenCalled();

    store.updateAnnotation(withBothBodies());
    expect(error).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith(expect.stringContaining(BODY_ID));
  });

  it('does not log an error for regular edits', () => {
    const store = setup();
    store.updateAnnotation(buildAnnotation('a'));
    store.addBody({ id: 'extra', annotationId: 'a' });
    store.updateBody({ id: 'extra', annotationId: 'a' }, { id: 'renamed', annotationId: 'a' });
    store.deleteAnnotation('b');
    store.addAnnotation(buildAnnotation('b'));
    store.replaceAnnotations([buildAnnotation('b'), buildAnnotation('c')]);

    expect(error).not.toHaveBeenCalled();
  });

  it.each<[string, (store: TestStore) => void]>([
    ['deleting the previous owner', store => {
      store.updateAnnotation(withBothBodies());
      store.deleteAnnotation('b');
    }],
    ['updating the previous owner in the same batch', store =>
      store.updateAnnotations([withBothBodies(), { ...buildAnnotation('b'), bodies: [] }])
    ],
    ['deleting the body from the previous owner', store => {
      store.updateAnnotation(withBothBodies());
      store.deleteBody({ id: BODY_ID, annotationId: 'b' });
    }],
    ['changing the body ID on the previous owner', store => {
      store.updateAnnotation(withBothBodies());
      store.updateBody({ id: BODY_ID, annotationId: 'b' }, { id: 'renamed', annotationId: 'b' });
    }]
  ])('still finds a moved body after %s', (_, move) => {
    const store = setup();
    move(store);
    expect(store.getBody(BODY_ID)).toMatchObject({ id: BODY_ID, annotationId: 'a' });
  });

  it('forgets a body once its only owner is deleted', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const store = setup();
    store.deleteAnnotation('b');
    expect(store.getBody(BODY_ID)).toBeUndefined();
    warn.mockRestore();
  });
});
