import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { Annotation, RuntimeAnnotation, RuntimeDraftAnnotation } from '../../src/model';
import { diffAnnotations } from '../../src/utils';
import {
  Ignore,
  createAnnotationStore,
  mergeChanges,
  Origin,
  shouldNotify,
  type AnnotationChanges,
  type DraftChanges,
  type StoreChangeEvent,
  type StoreChanges,
  type StoreObserver,
  type Update
} from '../../src/state';

const buildAnnotation = (overrides: Partial<Annotation> = {}): Annotation => ({
  id: 'annotation-1',
  target: { selector: { x: 1, y: 2 } },
  bodies: [],
  ...overrides
});

const buildDraft = (draftId: string, value = 'initial'): RuntimeDraftAnnotation => ({
  draftId,
  target: { draftId, selector: { value } },
  bodies: []
});

const emptyDrafts = (): DraftChanges<RuntimeDraftAnnotation> => ({
  started: [], updated: [], canceled: [], completed: [], promoted: []
});

const buildChanges = (
  annotations: Partial<AnnotationChanges<Annotation>> = {},
  drafts: Partial<DraftChanges<RuntimeDraftAnnotation>> = {}
): StoreChanges<Annotation> => ({
  created: [], updated: [], deleted: [],
  ...annotations,
  drafts: { ...emptyDrafts(), ...drafts }
});

const buildObserver = (options: StoreObserver<Annotation>['options'] = {}) => ({
  onChange: vi.fn(),
  options
});

const buildEvent = (
  annotations: Partial<AnnotationChanges<Annotation>> = {},
  origin = Origin.LOCAL,
  drafts: Partial<DraftChanges<RuntimeDraftAnnotation>> = {}
): StoreChangeEvent<Annotation> => ({
  origin,
  changes: buildChanges(annotations, drafts)
});

describe('shouldNotify', () => {
  it('exposes annotation-specific update metadata without requiring it for drafts', () => {
    type Changes = StoreChangeEvent<Annotation>['changes'];
    expectTypeOf<Changes['updated'][number]>().toEqualTypeOf<Update<Annotation>>();
    expectTypeOf<Changes['drafts']['updated'][number]>().toEqualTypeOf<{
      oldValue: RuntimeDraftAnnotation;
      newValue: RuntimeDraftAnnotation;
    }>();
    expectTypeOf<Changes['drafts']['promoted'][number]>().toEqualTypeOf<{
      draft: RuntimeDraftAnnotation;
      annotationId: string;
    }>();
  });

  it('never notifies for empty events, whatever the observer options', () => {
    const event = buildEvent();

    expect(shouldNotify(buildObserver(), event)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'drafts' }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ annotations: 'annotation-1' }), event)).toBe(false);
  });

  it('ignores silent events by default but allows an explicit origin filter', () => {
    const observer = buildObserver();
    const event = buildEvent({ created: [buildAnnotation()] }, Origin.SILENT);

    expect(shouldNotify(observer, event)).toBe(false);
    expect(shouldNotify(buildObserver({ origin: Origin.SILENT }), event)).toBe(true);
  });

  it('matches annotation filters against affected annotations', () => {
    const observer = buildObserver({ annotations: ['annotation-2', 'annotation-3'] });
    const event = buildEvent({
      updated: [diffAnnotations(
        buildAnnotation({ id: 'annotation-1' }),
        buildAnnotation({ id: 'annotation-1', target: { selector: { x: 2, y: 2 } } })
      )]
    });

    expect(shouldNotify(observer, event)).toBe(false);
    expect(shouldNotify(
      buildObserver({ annotations: 'annotation-1' }),
      event
    )).toBe(true);
  });

  it('matches draft filters against affected draft IDs', () => {
    const event = buildEvent({}, Origin.LOCAL, { started: [buildDraft('draft-1')] });

    expect(shouldNotify(buildObserver({ drafts: 'draft-2' }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ drafts: 'draft-1' }), event)).toBe(true);
    expect(shouldNotify(buildObserver({ annotations: 'annotation-1', drafts: 'draft-1' }), event)).toBe(true);
  });

  it('matches every draft state against draft filters', () => {
    const d = buildDraft('draft-1');
    const events = [
      buildEvent({}, Origin.LOCAL, { started: [d] }),
      buildEvent({}, Origin.LOCAL, { updated: [{ oldValue: d, newValue: buildDraft('draft-1', 'changed') }] }),
      buildEvent({}, Origin.LOCAL, { canceled: [d] }),
      buildEvent({}, Origin.LOCAL, { completed: [d] }),
      buildEvent({}, Origin.LOCAL, { promoted: [{ draft: d, annotationId: 'a-1' }] })
    ];

    events.forEach(event => {
      expect(shouldNotify(buildObserver({ drafts: 'draft-1' }), event)).toBe(true);
      expect(shouldNotify(buildObserver({ drafts: 'draft-2' }), event)).toBe(false);
      expect(shouldNotify(buildObserver({ scope: 'drafts' }), event)).toBe(true);
      expect(shouldNotify(buildObserver({ scope: 'annotations' }), event)).toBe(false);
    });
  });

  it('matches promotion events against the persistent annotation id', () => {
    const annotation = buildAnnotation({ id: 'server-id' });
    const event = buildEvent({ created: [annotation] }, Origin.LOCAL, {
      promoted: [{ draft: buildDraft('draft-1'), annotationId: 'server-id' }]
    });

    expect(shouldNotify(buildObserver({ annotations: 'server-id' }), event)).toBe(true);
    expect(shouldNotify(buildObserver({ annotations: 'draft-1' }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ drafts: 'draft-1' }), event)).toBe(true);
  });

  it('filters by scope while delivering mixed events to both scopes', () => {
    const annotation = buildAnnotation();
    const draft = buildDraft('draft-1');
    const annotationEvent = buildEvent({ created: [annotation] });
    const draftEvent = buildEvent({}, Origin.LOCAL, { started: [draft] });
    const mixed = buildEvent({ created: [annotation] }, Origin.LOCAL, {
      promoted: [{ draft, annotationId: annotation.id }]
    });

    expect(shouldNotify(buildObserver(), draftEvent)).toBe(true);
    expect(shouldNotify(buildObserver({ scope: 'annotations' }), draftEvent)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'drafts' }), annotationEvent)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'annotations' }), mixed)).toBe(true);
    expect(shouldNotify(buildObserver({ scope: 'drafts' }), mixed)).toBe(true);
    expect(shouldNotify(buildObserver({ scope: 'annotations', drafts: 'draft-1' }), mixed)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'drafts', annotations: annotation.id }), mixed)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'drafts', drafts: 'draft-1' }), mixed)).toBe(true);
    expect(shouldNotify(buildObserver({ scope: 'drafts', origin: Origin.REMOTE }), mixed)).toBe(false);
  });

  it('applies ignore to annotation scope even when a mixed event has draft changes', () => {
    const annotation = buildAnnotation({ bodies: [{ id: 'body-1', value: 'before' }] });
    const event = buildEvent({
      updated: [diffAnnotations(annotation, {
        ...annotation, bodies: [{ id: 'body-1', value: 'after' }]
      })]
    }, Origin.LOCAL, {
      canceled: [buildDraft('draft-1')]
    });

    expect(shouldNotify(buildObserver({ scope: 'annotations', ignore: Ignore.BODY_ONLY }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'all', ignore: Ignore.BODY_ONLY }), event)).toBe(true);
    expect(shouldNotify(buildObserver({
      scope: 'all', ignore: Ignore.BODY_ONLY, annotations: annotation.id
    }), event)).toBe(false);
  });

  it('filters body-only and target-only changes as configured', () => {
    const annotation = buildAnnotation({ bodies: [{ id: 'body-1', value: 'before' }] });
    const bodyChange = buildEvent({
      updated: [diffAnnotations(
        annotation,
        buildAnnotation({ bodies: [{ id: 'body-1', value: 'after' }] })
      )]
    });
    const targetChange = buildEvent({
      updated: [diffAnnotations(
        annotation,
        buildAnnotation({ target: { selector: { x: 2, y: 2 } }, bodies: annotation.bodies })
      )]
    });

    expect(shouldNotify(buildObserver({ ignore: Ignore.BODY_ONLY }), bodyChange)).toBe(false);
    expect(shouldNotify(buildObserver({ ignore: Ignore.BODY_ONLY }), targetChange)).toBe(true);
    expect(shouldNotify(buildObserver({ ignore: Ignore.TARGET_ONLY }), targetChange)).toBe(false);
    expect(shouldNotify(buildObserver({ ignore: Ignore.TARGET_ONLY }), bodyChange)).toBe(true);
  });
});

describe('mergeChanges', () => {
  type Changes = StoreChanges<Annotation>;

  const foldLeft = (...events: Changes[]) =>
    events.reduce((acc, e) => mergeChanges(acc, e));

  const foldRight = (...events: Changes[]) =>
    events.reduceRight((acc, e) => mergeChanges(e, acc));

  describe('annotations', () => {
    it('combines sequential updates using the first old value and final new value', () => {
      const oldValue = buildAnnotation({ bodies: [{ id: 'body-1', value: 'before' }] });
      const middleValue = buildAnnotation({ bodies: [{ id: 'body-1', value: 'middle' }] });
      const finalValue = buildAnnotation({ bodies: [{ id: 'body-1', value: 'final' }] });

      const merged = mergeChanges(
        buildChanges({ updated: [diffAnnotations(oldValue, middleValue)] }),
        buildChanges({ updated: [diffAnnotations(middleValue, finalValue)] })
      );

      expect(merged.updated).toEqual([diffAnnotations(oldValue, finalValue)]);
      expect(merged.created).toEqual([]);
      expect(merged.deleted).toEqual([]);
    });

    it('cancels reversed annotation and draft updates using deep equality', () => {
      const before = buildAnnotation({ properties: { tags: ['before'] } });
      const after = buildAnnotation({ properties: { tags: ['after'] } });
      const reverted = buildAnnotation({ properties: { tags: ['before'] } });
      const originalDraft = buildDraft('draft-1', 'before');
      const changedDraft = buildDraft('draft-1', 'after');
      const revertedDraft = buildDraft('draft-1', 'before');

      const merged = mergeChanges(
        buildChanges(
          { updated: [diffAnnotations(before, after)] },
          { updated: [{ oldValue: originalDraft, newValue: changedDraft }] }
        ),
        buildChanges(
          { updated: [diffAnnotations(after, reverted)] },
          { updated: [{ oldValue: changedDraft, newValue: revertedDraft }] }
        )
      );

      expect(merged.updated).toEqual([]);
      expect(merged.drafts.updated).toEqual([]);
    });

    it('cancels a create followed by a delete', () => {
      const created = buildAnnotation();

      expect(mergeChanges(
        buildChanges({ created: [created] }),
        buildChanges({ deleted: [created] })
      )).toEqual(buildChanges());
    });

    it('coalesces deletion and recreation of an annotation into an update', () => {
      const before = buildAnnotation({ bodies: [{ id: 'body-1', value: 'before' }] });
      const after = buildAnnotation({ bodies: [{ id: 'body-1', value: 'after' }] });

      const merged = mergeChanges(
        buildChanges({ deleted: [before] }),
        buildChanges({ created: [after] })
      );

      expect(merged).toEqual(buildChanges({ updated: [diffAnnotations(before, after)] }));
    });

    it('produces no change when an annotation is deleted and recreated identically', () => {
      const annotation = buildAnnotation();

      const merged = mergeChanges(
        buildChanges({ deleted: [annotation] }),
        buildChanges({ created: [buildAnnotation()] })
      );

      expect(merged).toEqual(buildChanges());
    });
  });

  describe('drafts', () => {
    it('coalesces started and updated drafts while merging annotation changes separately', () => {
      const annotation = buildAnnotation({ id: 'same-id' });
      const initial = buildDraft('same-id', 'initial');
      const updated = buildDraft('same-id', 'updated');
      const old = buildDraft('other', 'before');
      const middle = buildDraft('other', 'middle');
      const latest = buildDraft('other', 'after');

      const result = mergeChanges(
        buildChanges(
          { created: [annotation] },
          { started: [initial], updated: [{ oldValue: old, newValue: middle }] }
        ),
        buildChanges({}, {
          updated: [
            { oldValue: initial, newValue: updated },
            { oldValue: middle, newValue: latest }
          ]
        })
      );

      expect(result).toEqual(buildChanges(
        { created: [annotation] },
        { started: [updated], updated: [{ oldValue: old, newValue: latest }] }
      ));
    });

    it('cancels a draft that was started and then canceled', () => {
      const started = buildDraft('draft-1');
      const merged = mergeChanges(
        buildChanges({}, { started: [started] }),
        buildChanges({}, { canceled: [started] })
      );

      expect(merged).toEqual(buildChanges());
    });

    it('retains the original draft when an update is followed by cancellation', () => {
      const before = buildDraft('draft-1', 'before');
      const after = buildDraft('draft-1', 'after');
      const merged = mergeChanges(
        buildChanges({}, { updated: [{ oldValue: before, newValue: after }] }),
        buildChanges({}, { canceled: [after] })
      );

      expect(merged.drafts.canceled).toEqual([before]);
      expect(merged.drafts.updated).toEqual([]);
    });

    it('keeps start and completion when a draft is started and completed in one window', () => {
      const started = buildDraft('draft-1', 'drawn');
      const completed = buildDraft('draft-1', 'final');
      const merged = foldLeft(
        buildChanges({}, { started: [started] }),
        buildChanges({}, { completed: [completed] })
      );

      expect(merged.drafts.started).toEqual([completed]);
      expect(merged.drafts.completed).toEqual([completed]);
    });

    it('applies an update after completion to both started and completed', () => {
      const v1 = buildDraft('draft-1', 'v1');
      const v2 = buildDraft('draft-1', 'v2');
      const v3 = buildDraft('draft-1', 'v3');

      const merged = foldLeft(
        buildChanges({}, { started: [v1] }),
        buildChanges({}, { completed: [v2] }),
        buildChanges({}, { updated: [{ oldValue: v2, newValue: v3 }] })
      );

      expect(merged.drafts.started).toEqual([v3]);
      expect(merged.drafts.completed).toEqual([v3]);
      expect(merged.drafts.updated).toEqual([]);
    });

    it('applies an update to a draft completed in an earlier window', () => {
      const v1 = buildDraft('draft-1', 'v1');
      const v2 = buildDraft('draft-1', 'v2');

      const merged = mergeChanges(
        buildChanges({}, { completed: [v1] }),
        buildChanges({}, { updated: [{ oldValue: v1, newValue: v2 }] })
      );

      expect(merged.drafts.completed).toEqual([v2]);
      expect(merged.drafts.updated).toEqual([]);
    });

    it('replaces updates with a completion carrying the final state', () => {
      const before = buildDraft('draft-1', 'before');
      const after = buildDraft('draft-1', 'after');

      const merged = mergeChanges(
        buildChanges({}, { updated: [{ oldValue: before, newValue: after }] }),
        buildChanges({}, { completed: [after] })
      );

      expect(merged.drafts.updated).toEqual([]);
      expect(merged.drafts.completed).toEqual([after]);
    });

    it('lets a cancellation void a completion from an earlier window', () => {
      const d = buildDraft('draft-1');
      const merged = mergeChanges(
        buildChanges({}, { completed: [d] }),
        buildChanges({}, { canceled: [d] })
      );

      expect(merged.drafts.completed).toEqual([]);
      expect(merged.drafts.canceled).toEqual([d]);
    });

    it('lets a promotion supersede a completion or update from an earlier window', () => {
      const before = buildDraft('draft-1', 'before');
      const after = buildDraft('draft-1', 'after');
      const entry = { draft: after, annotationId: 'a-1' };

      const afterCompleted = mergeChanges(
        buildChanges({}, { completed: [after] }),
        buildChanges({}, { promoted: [entry] })
      );
      const afterUpdated = mergeChanges(
        buildChanges({}, { updated: [{ oldValue: before, newValue: after }] }),
        buildChanges({}, { promoted: [entry] })
      );

      [afterCompleted, afterUpdated].forEach(merged => {
        expect(merged.drafts).toEqual({ ...emptyDrafts(), promoted: [entry] });
      });
    });

    describe.each([
      ['left', foldLeft],
      ['right', foldRight]
    ])('started, completed and then ended within one window (%s fold)', (_, fold) => {
      const started = buildDraft('draft-1', 'v1');
      const completed = buildDraft('draft-1', 'v2');

      it('communicates nothing about a draft that is promoted', () => {
        const annotation = buildAnnotation({ id: 'a-1' });
        const merged = fold(
          buildChanges({}, { started: [started] }),
          buildChanges({}, { completed: [completed] }),
          buildChanges({ created: [annotation] }, { promoted: [{ draft: completed, annotationId: 'a-1' }] })
        );

        expect(merged.drafts).toEqual(emptyDrafts());
        expect(merged.created).toEqual([annotation]);
      });

      it('communicates nothing about a draft that is canceled', () => {
        const merged = fold(
          buildChanges({}, { started: [started] }),
          buildChanges({}, { completed: [completed] }),
          buildChanges({}, { canceled: [completed] })
        );

        expect(merged).toEqual(buildChanges());
      });
    });

    it('communicates nothing about a draft started and promoted in one merge', () => {
      const d = buildDraft('draft-1');
      const annotation = buildAnnotation({ id: 'a-1' });

      const merged = mergeChanges(
        buildChanges({}, { started: [d] }),
        buildChanges({ created: [annotation] }, { promoted: [{ draft: d, annotationId: 'a-1' }] })
      );

      expect(merged.drafts).toEqual(emptyDrafts());
      expect(merged.created).toEqual([annotation]);
    });
  });

  describe('with a real store', () => {
    it('batches a draft start and promotion into an annotation creation', () => {
      const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
      const events: Array<StoreChangeEvent<RuntimeAnnotation, RuntimeDraftAnnotation>> = [];
      store.observe(event => events.push(event));

      const draft = store.startDraft({ draftId: 'draft-1', target: { selector: {} } });
      const annotation = store.promoteDraft(draft.draftId);

      const merged = mergeChanges(events[0]!.changes, events[1]!.changes);
      expect(merged.created).toEqual([annotation]);
      expect(merged.drafts).toEqual(emptyDrafts());
    });
  });
});