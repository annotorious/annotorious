import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { Annotation, RuntimeAnnotation, RuntimeDraftAnnotation } from '../../src/model';
import { diffAnnotations } from '../../src/utils';
import {
  Ignore,
  createAnnotationStore,
  mergeChanges,
  Origin,
  shouldNotify,
  type ChangeSet,
  type StoreChangeEvent,
  type StoreObserver,
  type Update
} from '../../src/state';

const buildAnnotation = (overrides: Partial<Annotation> = {}): Annotation => ({
  id: 'annotation-1',
  target: { selector: { x: 1, y: 2 } },
  bodies: [],
  ...overrides
});

const buildObserver = (options: StoreObserver<Annotation>['options'] = {}) => ({
  onChange: vi.fn(),
  options
});

const buildEvent = (
  annotations: ChangeSet<Annotation, Update<Annotation>>,
  origin = Origin.LOCAL,
  drafts: StoreChangeEvent<Annotation>['changes']['drafts'] = {}
): StoreChangeEvent<Annotation> => ({
  origin,
  changes: { ...annotations, drafts }
});

describe('shouldNotify', () => {
  it('exposes annotation-specific update metadata without requiring it for drafts', () => {
    type Changes = StoreChangeEvent<Annotation>['changes'];
    expectTypeOf<NonNullable<Changes['updated']>[number]>().toEqualTypeOf<Update<Annotation>>();
    expectTypeOf<NonNullable<Changes['drafts']['updated']>[number]>().toEqualTypeOf<{
      oldValue: RuntimeDraftAnnotation;
      newValue: RuntimeDraftAnnotation;
    }>();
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
    const event = buildEvent({}, Origin.LOCAL, {
      created: [{
        draftId: 'draft-1',
        target: { selector: { x: 1, y: 2 }, draftId: 'draft-1' },
        bodies: []
      }]
    });

    expect(shouldNotify(buildObserver({ drafts: 'draft-2' }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ drafts: 'draft-1' }), event)).toBe(true);
    expect(shouldNotify(buildObserver({ annotations: 'annotation-1', drafts: 'draft-1' }), event)).toBe(true);
  });

  it('filters completed drafts by scope, ID and origin', () => {
    const event = buildEvent({}, Origin.REMOTE, {
      completed: [{ draftId: 'draft-1', target: { selector: {}, draftId: 'draft-1' }, bodies: [] }]
    });
    expect(shouldNotify(buildObserver({ scope: 'drafts', drafts: 'draft-1', origin: Origin.REMOTE }), event)).toBe(true);
    expect(shouldNotify(buildObserver({ scope: 'annotations' }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'drafts', drafts: 'other' }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ scope: 'drafts', origin: Origin.LOCAL }), event)).toBe(false);
  });

  it('matches promotion events against the persistent annotation id', () => {
    const annotation = buildAnnotation({ id: 'server-id' });
    const event = buildEvent({ created: [annotation] }, Origin.LOCAL, {
      deleted: [{ draftId: 'draft-1', target: { selector: {}, draftId: 'draft-1' }, bodies: [] }]
    });

    expect(shouldNotify(buildObserver({ annotations: 'server-id' }), event)).toBe(true);
    expect(shouldNotify(buildObserver({ annotations: 'draft-1' }), event)).toBe(false);
    expect(shouldNotify(buildObserver({ drafts: 'draft-1' }), event)).toBe(true);
  });

  it('filters by scope while delivering mixed events to both scopes', () => {
    const annotation = buildAnnotation();
    const draft = {
      draftId: 'draft-1',
      target: { selector: { x: 1, y: 2 }, draftId: 'draft-1' },
      bodies: []
    };
    const annotationEvent = buildEvent({ created: [annotation] });
    const draftEvent = buildEvent({}, Origin.LOCAL, { created: [draft] });
    const mixed = buildEvent({ created: [annotation] }, Origin.LOCAL, { deleted: [draft] });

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
      deleted: [{ draftId: 'draft-1', target: { selector: {}, draftId: 'draft-1' }, bodies: [] }]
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
  const draft = (draftId: string, value: string): RuntimeDraftAnnotation => ({
    draftId,
    target: { draftId, selector: { value } },
    bodies: []
  });

  it('retains completion snapshots when merging draft changes', () => {
    const completed = draft('draft-1', 'finished');
    const merged = mergeChanges(
      { drafts: { completed: [completed] } },
      { drafts: { deleted: [completed] } }
    );
    expect(merged.drafts.completed).toEqual([completed]);
    expect(merged.drafts.deleted).toEqual([completed]);
  });

  it('combines sequential updates using the first old value and final new value', () => {
    const oldValue = buildAnnotation({ bodies: [{ id: 'body-1', value: 'before' }] });
    const middleValue = buildAnnotation({ bodies: [{ id: 'body-1', value: 'middle' }] });
    const finalValue = buildAnnotation({ bodies: [{ id: 'body-1', value: 'final' }] });

    const merged = mergeChanges(
      { updated: [diffAnnotations(oldValue, middleValue)] },
      { updated: [diffAnnotations(middleValue, finalValue)] }
    );

    expect(merged.updated).toEqual([diffAnnotations(oldValue, finalValue)]);
    expect(merged.created).toEqual([]);
    expect(merged.deleted).toEqual([]);
  });

  it('cancels reversed annotation and draft updates using deep equality', () => {
    const before = buildAnnotation({ properties: { tags: ['before'] } });
    const after = buildAnnotation({ properties: { tags: ['after'] } });
    const reverted = buildAnnotation({ properties: { tags: ['before'] } });
    const originalDraft = draft('draft-1', 'before');
    const changedDraft = draft('draft-1', 'after');
    const revertedDraft = draft('draft-1', 'before');

    const merged = mergeChanges(
      { updated: [diffAnnotations(before, after)], drafts: { updated: [
        { oldValue: originalDraft, newValue: changedDraft }
      ] } },
      { updated: [diffAnnotations(after, reverted)], drafts: { updated: [
        { oldValue: changedDraft, newValue: revertedDraft }
      ] } }
    );

    expect(merged.updated).toEqual([]);
    expect(merged.drafts.updated).toEqual([]);
  });

  it('cancels a create followed by a delete', () => {
    const created = buildAnnotation();

    expect(mergeChanges(
      { created: [created] },
      { deleted: [created] }
    )).toEqual({ created: [], deleted: [], updated: [] });
  });

  it('coalesces created and updated drafts while merging annotation changes separately', () => {
    const annotation = buildAnnotation({ id: 'same-id' });
    const initial = draft('same-id', 'initial');
    const updated = draft('same-id', 'updated');
    const old = draft('other', 'before');
    const middle = draft('other', 'middle');
    const latest = draft('other', 'after');

    const result = mergeChanges(
      { created: [annotation], drafts: { created: [initial], updated: [{ oldValue: old, newValue: middle }] } },
      { drafts: { updated: [
        { oldValue: initial, newValue: updated },
        { oldValue: middle, newValue: latest }
      ] } }
    );

    expect(result).toEqual({
      created: [annotation], updated: [], deleted: [],
      drafts: { created: [updated], updated: [{ oldValue: old, newValue: latest }], deleted: [] }
    });
  });

  it('cancels draft creation followed by deletion and preserves draft-only batches', () => {
    const created = draft('draft-1', 'created');
    const first = mergeChanges({}, { drafts: { created: [created] } });
    const merged = mergeChanges(first, { drafts: { deleted: [created] } });

    expect(merged).toEqual({
      created: [], updated: [], deleted: [],
      drafts: { created: [], updated: [], deleted: [] }
    });
  });

  it('retains the original draft when an update is followed by deletion', () => {
    const before = draft('draft-1', 'before');
    const after = draft('draft-1', 'after');
    const merged = mergeChanges(
      { drafts: { updated: [{ oldValue: before, newValue: after }] } },
      { drafts: { deleted: [after] } }
    );

    expect(merged.drafts?.deleted).toEqual([before]);
    expect(merged.drafts?.updated).toEqual([]);
  });

  it('treats a draft deleted and recreated with the same ID as an update', () => {
    const before = draft('draft-1', 'before');
    const after = draft('draft-1', 'after');
    const merged = mergeChanges(
      { drafts: { deleted: [before] } },
      { drafts: { created: [after] } }
    );

    expect(merged.drafts).toEqual({
      created: [], deleted: [], updated: [{ oldValue: before, newValue: after }]
    });
  });

  it('coalesces deletion and recreation of an annotation into an update', () => {
    const before = buildAnnotation({ bodies: [{ id: 'body-1', value: 'before' }] });
    const after = buildAnnotation({ bodies: [{ id: 'body-1', value: 'after' }] });
    const merged = mergeChanges({ deleted: [before] }, { created: [after] });

    expect(merged).toEqual({ created: [], deleted: [], updated: [diffAnnotations(before, after)] });
  });

  it('batches a draft creation and promotion into an annotation creation', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const events: Array<StoreChangeEvent<RuntimeAnnotation, RuntimeDraftAnnotation>> = [];
    store.observe(event => events.push(event));
    const draft = store.addDraft({ draftId: 'draft-1', target: { selector: {} } });
    const annotation = store.promoteDraft(draft.draftId);

    const merged = mergeChanges(events[0]!.changes, events[1]!.changes);
    expect(merged.created).toEqual([annotation]);
    expect(merged.drafts.created).toEqual([]);
    expect(merged.drafts).toEqual({ created: [], deleted: [], updated: [] });
  });
});
