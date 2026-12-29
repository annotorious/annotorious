import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../model';
import { diffAnnotations } from '../utils';
import { createDraftStore, type DraftInput } from './annotation-store-drafts';
import {
  normalizeAnnotation,
  partitionAddUpdate,
  sanitize
} from './annotation-store-utils';
import {
  Origin,
  shouldNotify,
  type StoreChangeEvent,
  type StoreObserver,
  type StoreObserveOptions,
  type Update,
  type AnnotationChanges,
  type DraftChanges
} from './annotation-store-observer';

type AnnotationBodyIdentifier = { id: string, annotationId: string };

export type AnnotationStore<T extends RuntimeAnnotation, D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation> =
  ReturnType<typeof createAnnotationStore<T, D>>;

export const createAnnotationStore = <
  T extends RuntimeAnnotation, 
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
>() => {
  const annotationIndex = new Map<string, T>();

  // Maps body ID to annotation ID. A body belongs to exactly one annotation, 
  // and body IDs must be unique across all annotations.
  const bodyIndex = new Map<string, string>();

  const observers: StoreObserver<T, D>[] = [];
  const draftStore = createDraftStore<D>();

  /** Event emission **/

  const observe = (
    onChange: { (event: StoreChangeEvent<T, D>): void },
    options: StoreObserveOptions = {}
  ) => {
    observers.push({ onChange, options });
  }

  const unobserve = (onChange: (event: StoreChangeEvent<T, D>) => void) => {
    const idx = observers.findIndex(observer => observer.onChange == onChange);
    if (idx > -1)
      observers.splice(idx, 1);
  }

  const emit = (
    origin: Origin,
    annotationChanges: Partial<AnnotationChanges<T>> = {},
    draftChanges: Partial<DraftChanges<D>> = {}
  ) => {
    const event: StoreChangeEvent<T, D> = {
      origin,
      changes: {
        created: annotationChanges.created || [],
        updated: annotationChanges.updated || [],
        deleted: annotationChanges.deleted || [],
        drafts: {
          started: draftChanges.started || [],
          updated: draftChanges.updated || [],
          canceled: draftChanges.canceled || [],
          completed: draftChanges.completed || [],
          promoted: draftChanges.promoted || []
        }
      }
    };

    observers.forEach(observer => {
      if (shouldNotify(observer, event))
        observer.onChange(event);
    });
  }

  /** Drafts **/

  const startDraft = (input: DraftInput<D>, origin = Origin.LOCAL) => {
    const draft = draftStore.addDraft(input);
    emit(origin, {}, { started: [draft] });
    return draft;
  }

  const updateDraft = (draft: D, origin = Origin.LOCAL) => {
    const update = draftStore.updateDraft(draft);
    emit(origin, {}, { updated: [update] });
    return update.newValue;
  }

  const cancelDraft = (draftId: string, origin = Origin.LOCAL) => {
    const canceled = draftStore.clearDraft(draftId);
    if (canceled)
      emit(origin, {}, { canceled: [canceled] });
  }

  const cancelDrafts = (origin = Origin.LOCAL) => {
    const canceled = draftStore.clearDrafts();
    if (canceled.length > 0)
      emit(origin, {}, { canceled });
  }

  const completeDraft = (draftId: string, origin = Origin.LOCAL): D => {
    const { draft, changed } = draftStore.completeDraft(draftId);
    if (changed)
      emit(origin, {}, { completed: [draft] });
    return draft;
  }

  const getDraft = draftStore.getDraft;
  const getDrafts = draftStore.getDrafts;

  /**
   * Promotes a draft to annotation, assigning a new ID. The host application
   * can pass a partial annotation as a second argument, to override parts of
   * the draft or assign a custom ID. The merge is shallow: each given field
   * replaces the corresponding field of the draft.
   */
  const promoteDraft = (
    draftId: string,
    overrides?: Partial<T>,
    origin = Origin.LOCAL
  ): T => {
    const draft = getDraft(draftId);
    if (!draft)
      throw new Error(`Cannot promote draft ${draftId} - does not exist`);

    const { draftId: _, target, bodies, properties, ...contents } = draft;
    const { draftId: _targetDraftId, ...annotationTarget } = target;

    const annotationBodies = bodies.map(({ draftId: _bodyDraftId, ...body }) => ({
      ...body,
      annotationId: ''
    }));

    const promoted = normalizeAnnotation<RuntimeAnnotation>({
      ...contents,
      ...(properties === undefined ? {} : { properties }),
      target: { ...annotationTarget, annotationId: '' },
      bodies: annotationBodies,
      ...(overrides as Partial<RuntimeAnnotation> | undefined)
    }) as T;

    if (annotationIndex.has(promoted.id))
      throw new Error(`Cannot promote draft to annotation ${promoted.id} - exists already`);

    const consumedDraft = draftStore.clearDraft(draftId);
    if (!consumedDraft)
      throw new Error(`Cannot promote draft ${draftId} - does not exist`);

    insertOneAnnotation(promoted);

    emit(
      origin, 
      { created: [promoted] }, 
      { promoted: [{ draft: consumedDraft, annotationId: promoted.id }] }
    );

    return promoted;
  }

  /** Body index **/

  const indexBody = (bodyId: string, annotationId: string) => {
    const owner = bodyIndex.get(bodyId);
    if (owner !== undefined && owner !== annotationId)
      console.error(`Store integrity error: body ${bodyId} added to annotation ${annotationId}, but already belongs to ${owner}`);

    bodyIndex.set(bodyId, annotationId);
  }

  // Keeps the entry if the body ID was since re-used by another annotation
  const unindexBody = (bodyId: string, annotationId: string) => {
    if (bodyIndex.get(bodyId) === annotationId)
      bodyIndex.delete(bodyId);
  }

  /** Annotations **/

  const insertOneAnnotation = (annotation: T) => {
    annotationIndex.set(annotation.id, annotation);
    annotation.bodies.forEach(b => indexBody(b.id, annotation.id));
  }

  const addAnnotation = (
    annotation: Omit<T, 'id'> & { id?: T['id'] | undefined },
    origin = Origin.LOCAL
  ): T => {
    const prepared = normalizeAnnotation(annotation);
    if (annotationIndex.has(prepared.id)) {
      throw Error(`Cannot add annotation ${prepared.id} - exists already`);
    }

    insertOneAnnotation(prepared);
    emit(origin, { created: [prepared] });
    return prepared;
  }

  const addBody = (body: T['bodies'][number], origin = Origin.LOCAL) => {
    const oldValue = annotationIndex.get(body.annotationId);
    if (oldValue) {
      const newValue = { 
        ...oldValue,
        bodies: [ ...oldValue.bodies, body ]
      };

      annotationIndex.set(oldValue.id, newValue);

      indexBody(body.id, newValue.id);

      const update: Update<T> = {
        oldValue, newValue, bodiesCreated: [ body ]
      };

      emit(origin, { updated: [update] });
    } else {
      console.warn(`Attempt to add body to missing annotation: ${body.annotationId}`);
    }
  }

  /** Clears both persisted annotations and transient drafts. */
  const clear = (origin = Origin.LOCAL) => {
    const deletedAnnotations = [...annotationIndex.values()];

    annotationIndex.clear();
    bodyIndex.clear();
    const deletedDrafts = draftStore.clearDrafts();

    if (deletedAnnotations.length > 0 || deletedDrafts.length > 0)
      emit(origin, { deleted: deletedAnnotations }, { canceled: deletedDrafts });
  }

  const deleteOneAnnotation = (id: string) => {
    const existing = annotationIndex.get(id);
    if (existing) {
      annotationIndex.delete(id);
      existing.bodies.forEach(b => unindexBody(b.id, id));
      return existing;
    } else {
      console.warn(`Attempt to delete missing annotation: ${id}`);
    }
  }

  const deleteAnnotation = (id: string, origin = Origin.LOCAL) => {
    const deleted = deleteOneAnnotation(id);
    if (deleted)
      emit(origin, { deleted: [ deleted  ]});
  }

  const deleteAnnotations = (annotationIds: string[], origin = Origin.LOCAL) => {
    const deleted = annotationIds.reduce((deleted, id) => {
      const existing = deleteOneAnnotation(id);
      return existing ? [...deleted, existing] : deleted;
    }, [] as T[]);

    if (deleted.length > 0)
      emit(origin, { deleted });
  }

  const deleteOneBody = (body: AnnotationBodyIdentifier) => {
    const oldAnnotation = annotationIndex.get(body.annotationId);

    if (oldAnnotation) {
      const oldBody = oldAnnotation.bodies.find(b => b.id === body.id);

      if (oldBody) {
        unindexBody(oldBody.id, oldAnnotation.id);

        const newAnnotation = {
          ...oldAnnotation,
          bodies: oldAnnotation.bodies.filter(b => b.id !== body.id)
        };

        annotationIndex.set(oldAnnotation.id, newAnnotation);

        const update: Update<T> = {
          oldValue: oldAnnotation, newValue: newAnnotation, bodiesDeleted: [oldBody]
        };

        return update;
      } else {
        console.warn(`Attempt to delete missing body ${body.id} from annotation ${body.annotationId}`);
      }
    } else {
      console.warn(`Attempt to delete body from missing annotation ${body.annotationId}`);
    }
  }
 
  const deleteBody = (body: AnnotationBodyIdentifier, origin = Origin.LOCAL) => {
    const updated = deleteOneBody(body);
    if (updated)
      emit(origin, { updated: [ updated  ]});
  }

  const deleteBodies = (bodies: AnnotationBodyIdentifier[], origin = Origin.LOCAL) => {
    const updated = bodies
      .map(b => deleteOneBody(b)!)
      .filter(Boolean);

    if (updated.length > 0)
      emit(origin, { updated });
  }

  const getAnnotation = (id: string): T | undefined => {
    const a = annotationIndex.get(id);
    return a ? {...a} : undefined;
  }

  const getAnnotations = () => [...annotationIndex.values()];

  const getBody = (id: string): T['bodies'][number] | undefined => {
    const annotationId = bodyIndex.get(id);
    if (annotationId) {
      const annotation = getAnnotation(annotationId);
      const body = annotation!.bodies.find(b => b.id === id);
      if (body) {
        return body;
      } else {
        console.error(`Store integrity error: body ${id} in index, but not in annotation`);
      }
    } else {
      console.warn(`Attempt to retrieve missing body: ${id}`);
    }
  }

  /**
   * Replaces the store's contents with the given annotations, preserving the
   * identity of any annotation that survives the replacement.
   *
   * For each annotation currently in the store:
   * - if its id is in the input, the existing entry is updated in place — so
   *   observers (including the selection state) keep their reference;
   * - if its id is absent from the input, the entry is deleted.
   *
   * Annotations in the input that don't yet exist in the store are inserted.
   *
   * Use this when you have an authoritative full list of annotations and need
   * the store to mirror it. Unlike clearing and reinserting the entire list, this
   * preserves selection and any other state keyed on annotation id for
   * annotations that survive.
   *
   * Emits a single change event with `created`, `updated`, and `deleted` populated.
   *
   * @see upsertAnnotations for the "merge in" variant that never deletes.
   */
  const replaceAnnotations = (annotations: T[], origin = Origin.LOCAL): T[] => {
    const { all, toAdd, toUpdate } = partitionAddUpdate(annotations, annotationIndex);

    const incomingIds = new Set([...toAdd, ...toUpdate].map(a => a.id));
    const deleted = [...annotationIndex.keys()]
      .filter(id => !incomingIds.has(id))
      .map(id => deleteOneAnnotation(id)!)
      .filter(Boolean);

    const updated = toUpdate.map(a => updateOneAnnotation(a)!).filter(Boolean);
    toAdd.forEach(insertOneAnnotation);

    emit(origin, { created: toAdd, updated, deleted });
    return all.map(annotation => annotationIndex.get(annotation.id)!);
  }

  const updateOneAnnotation = (annotation: T) => {
    const oldValue = annotationIndex.get(annotation.id);
    if (oldValue) {
      const updated = sanitize(annotation);
      const update: Update<T> = diffAnnotations(oldValue, updated);

      annotationIndex.set(updated.id, updated);

      oldValue.bodies.forEach(b => unindexBody(b.id, oldValue.id));
      updated.bodies.forEach(b => indexBody(b.id, updated.id));

      return update;
    } else {
      console.warn(`Cannot update annotation ${annotation.id} - does not exist`);
    }
  }

  const updateAnnotation = (annotation: T, origin = Origin.LOCAL) => {
    const update = updateOneAnnotation(annotation);
    if (update)
      emit(origin, { updated: [update] })
  }

  const updateAnnotations = (annotations: T[], origin = Origin.LOCAL) => {
    const updated = annotations.reduce((updated, annotation) => {
      const u = updateOneAnnotation(annotation);
      return u ? [...updated, u] : updated;
    }, [] as Update<T>[]);

    if (updated.length > 0)
      emit(origin, { updated });
  }

  const updateOneBody = (oldBodyId: AnnotationBodyIdentifier, newBody: T['bodies'][number]) => {
    if (oldBodyId.annotationId !== newBody.annotationId)
      throw 'Annotation integrity violation: annotation ID must be the same when updating bodies';

    const oldAnnotation = annotationIndex.get(oldBodyId.annotationId);
    if (oldAnnotation) {
      const oldBody = oldAnnotation.bodies.find(b => b.id === oldBodyId.id)!;

      const newAnnotation = { 
        ...oldAnnotation,
        bodies: oldAnnotation.bodies.map(b => b.id === oldBody.id ? newBody : b)
      };

      annotationIndex.set(oldAnnotation.id, newAnnotation);

      if (oldBody.id !== newBody.id) {
        unindexBody(oldBody.id, oldAnnotation.id);
        indexBody(newBody.id, newAnnotation.id);
      }

      return {
        oldValue: oldAnnotation, 
        newValue: newAnnotation,
        bodiesUpdated: [{ oldBody, newBody }]
      }
    } else {
      console.warn(`Attempt to add body to missing annotation ${oldBodyId.annotationId}`);
    }
  }

  const updateBody = (oldBodyId: AnnotationBodyIdentifier, newBody: T['bodies'][number], origin = Origin.LOCAL) => {
    const update = updateOneBody(oldBodyId, newBody);
    if (update)
      emit(origin, { updated: [ update ]} );
  }

  const updateBodies = (bodies: Array<T['bodies'][number]>, origin = Origin.LOCAL) => {
    const updated = bodies
      .map(b => updateOneBody({ id: b.id, annotationId: b.annotationId }, b)!)
      .filter(Boolean);

    emit(origin, { updated });
  }

  const updateOneTarget = (target: T['target']): Update<T> | undefined => {
    const oldValue = annotationIndex.get(target.annotationId);
    
    if (oldValue) {
      const newValue = { 
        ...oldValue, 
        target
      };

      annotationIndex.set(oldValue.id, newValue);

      return {
        oldValue, newValue, targetUpdated: { 
          oldTarget: oldValue.target,
          newTarget: target
        }
      };
    } else {
      console.warn(`Attempt to update target on missing annotation: ${target.annotationId}`);
    }
  }

  const updateTarget = (target: T['target'], origin = Origin.LOCAL) => {
    const update = updateOneTarget(target);
    if (update)
      emit(origin, { updated: [ update ]} );
  }

  const updateTargets = (targets: Array<T['target']>, origin = Origin.LOCAL) => {
    const updated = 
      targets.map(t => updateOneTarget(t)!).filter(Boolean);
    if (updated.length > 0)
      emit(origin, { updated });
  }

  const upsertAnnotation = (annotation: T, origin = Origin.LOCAL): T => {
    const exists = Boolean(annotationIndex.get(annotation.id));
    if (exists) {
      updateAnnotation(annotation, origin);
      return annotationIndex.get(annotation.id)!;
    } else {
      return addAnnotation(annotation, origin);
    }
  }

  /**
   * Merges the given annotations into the store without touching anything else.
   *
   * For each input annotation:
   * - if an annotation with the same id already exists, it is updated in place;
   * - otherwise, it is inserted as a new annotation.
   *
   * Annotations already in the store whose ids are absent from the input are
   * left untouched. Use this when you have a partial delta to apply on top of
   * the current state — for example, when redoing a creation or undoing a
   * deletion in the undo stack.
   *
   * Emits a single change event with `created` and `updated` populated.
   *
   * @see replaceAnnotations for the "mirror this exact list" variant that also deletes.
   */
  const upsertAnnotations = (annotations: T[], origin = Origin.LOCAL): T[] => {
    const { all, toAdd, toUpdate } = partitionAddUpdate(annotations, annotationIndex);

    const updated = toUpdate.map(a => updateOneAnnotation(a)!).filter(Boolean);
    toAdd.forEach(insertOneAnnotation);

    emit(origin, { created: toAdd, updated });
    return all.map(annotation => annotationIndex.get(annotation.id)!);
  }

	return {
    addAnnotation,
    addBody,
    cancelDraft,
    cancelDrafts,
    clear,
    completeDraft,
    deleteAnnotation,
    deleteAnnotations,
    deleteBody,
    deleteBodies,
    getAnnotation,
    getAnnotations,
    getBody,
    getDraft,
    getDrafts,
    observe,
    promoteDraft,
    replaceAnnotations,
    startDraft,
    unobserve,
    updateAnnotation,
    updateAnnotations,
    updateBody,
    updateBodies,
    updateDraft,
    updateTarget,
    updateTargets,
    upsertAnnotation,
    upsertAnnotations
	};

}
