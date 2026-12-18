import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DraftAnnotation, RuntimeAnnotation, RuntimeDraftAnnotation } from '../../src/model';
import { createAnnotationStore, Origin } from '../../src/state';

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('annotation drafts', () => {
  it('reports completion once, tracks it until removal, and respects origin and draft filters', () => {
    const store = createAnnotationStore<RuntimeAnnotation>();
    const local = vi.fn();
    const remote = vi.fn();
    store.observe(local, { scope: 'drafts', drafts: 'draft-1', origin: Origin.LOCAL });
    store.observe(remote, { scope: 'drafts', drafts: 'draft-1', origin: Origin.REMOTE });
    const draft = store.addDraft(buildDraft('draft-1'));
    local.mockClear();

    expect(store.completeDraft(draft.draftId, Origin.REMOTE)).toBe(draft);
    expect(remote).toHaveBeenCalledOnce();
    expect(remote.mock.lastCall?.[0].changes.drafts.completed).toEqual([draft]);
    expect(local).not.toHaveBeenCalled();
    expect(store.isDraftCompleted(draft.draftId)).toBe(true);
    expect(() => store.completeDraft(draft.draftId)).toThrow('already completed');
    expect(() => store.completeDraft('missing')).toThrow('does not exist');

    store.deleteDraft(draft.draftId);
    expect(store.isDraftCompleted(draft.draftId)).toBe(false);
    store.addDraft(buildDraft('draft-1'));
    store.completeDraft('draft-1');
    store.clear();
    expect(store.isDraftCompleted('draft-1')).toBe(false);
  });

  it('delivers completion to all observers before a synchronous promotion', () => {
    const store = createAnnotationStore<RuntimeAnnotation>();
    const received: string[] = [];
    store.addDraft(buildDraft('draft-1'));
    store.observe(event => {
      if (event.changes.drafts.completed?.length)
        store.promoteDraft('draft-1');
    });
    store.observe(event => {
      if (event.changes.drafts.completed?.length) received.push('completed');
      if (event.promotion) received.push('promoted');
    });
    store.completeDraft('draft-1');
    expect(received).toEqual(['completed', 'promoted']);
    expect(store.isDraftCompleted('draft-1')).toBe(false);
  });

  it('reports the origin of each draft change without storing it on the draft', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const onChange = vi.fn();
    store.observe(onChange);
    const draft = store.addDraft(buildDraft('remote'), Origin.REMOTE);
    expect(draft).not.toHaveProperty('origin');
    expect(onChange.mock.lastCall?.[0].origin).toBe(Origin.REMOTE);
    store.updateDraft(draft);
    expect(onChange.mock.lastCall?.[0].origin).toBe(Origin.LOCAL);
    expect(store.getDraft('remote')).not.toHaveProperty('origin');
    expect(store.promoteDraft('remote')).not.toHaveProperty('origin');
  });

  it('generates missing annotation and draft IDs', () => {
    const randomUUID = vi.fn()
      .mockReturnValueOnce('generated-annotation-id')
      .mockReturnValueOnce('generated-draft-id')
      .mockReturnValueOnce('generated-promoted-id');

    vi.stubGlobal('crypto', { randomUUID });

    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();

    const annotation = store.addAnnotation({
      target: { selector: { x: 1, y: 2 }, annotationId: '' },
      bodies: [{ id: 'body-1', annotationId: '', value: 'text' }]
    });

    const draft = store.addDraft({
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
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const onChange = vi.fn();
    store.observe(onChange);

    const draft = store.addDraft(buildDraft('draft-1'));

    expect(store.getAnnotations()).toEqual([]);
    expect(store.getDrafts()).toEqual([draft]);
    expect(store.getDraft('draft-1')).toBe(draft);
    expect(onChange.mock.lastCall?.[0]).not.toHaveProperty('promotion');

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      origin: Origin.LOCAL,
      changes: {
        created: [], updated: [], deleted: [],
        drafts: { created: [draft], updated: [], deleted: [] }
      }
    }));

    const updatedDraft: RuntimeDraftAnnotation = {
      ...draft,
      bodies: [{ id: 'draft-1-body', draftId: 'draft-1', value: 'updated' }]
    };
    const storedUpdate = store.updateDraft(updatedDraft);

    expect(store.getDraft('draft-1')).toBe(storedUpdate);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
      changes: {
        created: [], updated: [], deleted: [],
        drafts: { created: [], updated: [{ oldValue: draft, newValue: storedUpdate }], deleted: [] }
      }
    }));

    store.deleteDraft('draft-1');
    expect(store.getDrafts()).toEqual([]);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
      changes: {
        created: [], updated: [], deleted: [],
        drafts: { created: [], updated: [], deleted: [storedUpdate] }
      }
    }));
  });

  it('promotes a draft to a host-assigned ID with an atomic creation and deletion', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const onChange = vi.fn();
    store.observe(onChange);

    const draft = store.addDraft(buildDraft('draft-1'));
    const persisted = buildAnnotation('server-id-1');
    store.promoteDraft(draft.draftId, persisted);

    expect(store.getDrafts()).toEqual([]);
    expect(store.getAnnotations()).toEqual([persisted]);
    expect(store.getAnnotation('server-id-1')?.bodies[0]?.annotationId).toBe('server-id-1');

    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: {
        created: [persisted], updated: [], deleted: [],
        drafts: { created: [], updated: [], deleted: [draft] }
      },
      promotion: { draftId: draft.draftId, annotation: persisted }
    });
  });

  it('promotes draft contents with a new ID and removes draft references', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'generated-id' });
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const onChange = vi.fn();
    store.observe(onChange);
    const draft = store.addDraft({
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
      changes: {
        created: [promoted], updated: [], deleted: [],
        drafts: { created: [], updated: [], deleted: [draft] }
      },
      promotion: { draftId: draft.draftId, annotation: promoted }
    });
  });

  it('leaves the draft intact if a generated promotion ID already exists', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'existing-id' });
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    store.addAnnotation(buildAnnotation('existing-id'));
    const draft = store.addDraft(buildDraft('draft-1'));

    expect(() => store.promoteDraft(draft.draftId)).toThrow('exists already');
    expect(store.getDraft(draft.draftId)).toBe(draft);
  });

  it('notifies scoped observers with the complete promotion event', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const all = vi.fn();
    const annotations = vi.fn();
    const drafts = vi.fn();
    store.observe(all);
    store.observe(annotations, { scope: 'annotations' });
    store.observe(drafts, { scope: 'drafts' });
    const draft = store.addDraft(buildDraft('draft-1'));

    expect(all).toHaveBeenCalledTimes(1);
    expect(annotations).not.toHaveBeenCalled();
    expect(drafts).toHaveBeenCalledTimes(1);

    const promoted = store.promoteDraft(draft.draftId);
    expect(all).toHaveBeenCalledTimes(2);
    expect(annotations).toHaveBeenCalledTimes(1);
    expect(drafts).toHaveBeenCalledTimes(2);
    expect(annotations).toHaveBeenLastCalledWith({
      origin: Origin.LOCAL,
      changes: {
        created: [promoted], updated: [], deleted: [],
        drafts: { created: [], updated: [], deleted: [draft] }
      },
      promotion: { draftId: draft.draftId, annotation: promoted }
    });
    expect(drafts.mock.lastCall).toEqual(annotations.mock.lastCall);
  });

  it('accepts an optional annotation for a custom annotation type', () => {
    type SpecialAnnotation = RuntimeAnnotation & { requiredField: string };
    const store = createAnnotationStore<SpecialAnnotation>();
    const draft = { ...buildDraft('draft-1'), requiredField: 'value' };
    store.addDraft(draft);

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
    const draft = store.addDraft({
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
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    store.addAnnotation(buildAnnotation('server-id-1'));

    const draft = store.addDraft(buildDraft('draft-1'));

    expect(() => store.promoteDraft(draft.draftId, buildAnnotation('server-id-1')))
      .toThrow('Cannot promote draft to annotation server-id-1 - exists already');

    expect(store.getDraft(draft.draftId)).toBe(draft);
  });

  it('does not remap a persisted annotation through an ordinary update', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const persisted = buildAnnotation('server-id-1');
    store.addAnnotation(persisted);

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    store.updateAnnotation(buildAnnotation('server-id-2'));

    expect(store.getAnnotation('server-id-1')).toBeDefined();
    expect(store.getAnnotation('server-id-2')).toBeUndefined();
    warn.mockRestore();
  });

  it('clears drafts with the store and supports clearing drafts independently', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    store.addDraft(buildDraft('draft-1'));
    store.clearDrafts();
    expect(store.getDrafts()).toEqual([]);

    const draft = store.addDraft(buildDraft('draft-2'));
    const annotation = buildAnnotation('annotation-1');
    store.addAnnotation(annotation);
    
    const onChange = vi.fn();
    store.observe(onChange);
    store.clear();

    expect(store.getDrafts()).toEqual([]);
    expect(store.getAnnotations()).toEqual([]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      changes: {
        created: [], updated: [], deleted: [annotation],
        drafts: { created: [], updated: [], deleted: [draft] }
      }
    }));
  });
});
