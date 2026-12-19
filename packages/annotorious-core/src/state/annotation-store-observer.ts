import { dequal } from 'dequal/lite';
import type { Annotation, RuntimeDraftAnnotation } from '../model/annotation';
import { diffAnnotations } from '../utils/annotation-utils';

/** Interface for listening to changes in the annotation store **/
export interface StoreObserver<
  T extends Annotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> {

  onChange: { (event: StoreChangeEvent<T, D>): void };

  options: StoreObserveOptions;

}

export interface StoreChangeEvent<
  T extends Annotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> {

  origin: Origin;

  changes: StoreChanges<T, D>;

}

export interface StoreChanges<
  T extends Annotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> {

  created: T[];

  updated: Update<T>[];

  deleted: T[];

  drafts: DraftChanges<D>;

}

export type AnnotationChanges<T extends Annotation> = Pick<StoreChanges<T>, 'created' | 'updated' | 'deleted'>;

export interface Update<T extends Annotation> {

  oldValue: T;

  newValue: T;

  bodiesCreated?: Array<T['bodies'][number]>;

  bodiesDeleted?: Array<T['bodies'][number]>;

  bodiesUpdated?: Array<{ oldBody: T['bodies'][number], newBody: T['bodies'][number] }>;

  targetUpdated?: { oldTarget: T['target'], newTarget: T['target'] };

}

export interface DraftChanges<D extends RuntimeDraftAnnotation> {

  started: D[];

  updated: { oldValue: D, newValue: D }[];

  canceled: D[];

  completed: D[];

  promoted: { draft: D, annotationId: string }[];

}

/** Options to control which events the observer wants to get notified about **/
export interface StoreObserveOptions {

  /** Which changes trigger notification. Defaults to 'all' **/
  scope?: 'all' | 'annotations' | 'drafts';

  /** Filter body-only or target-only annotation updates - draft changes are unaffected **/
  ignore?: Ignore;

  /** Filter events by persistent annotation IDs **/
  annotations?: string | string[];

  /** Filter events by draft IDs. If both ID filters are provided, either may match **/
  drafts?: string | string[];

  /** Observe changes only for a specific origin **/
  origin?: Origin

}

/** Allows the observer to ignore certain event types **/
export enum Ignore { 

  // Don't notify this observer for changes that involve bodies only
  BODY_ONLY = 'BODY_ONLY',

  // Don't notify for changes on targets only
  TARGET_ONLY = 'TARGET_ONLY'

}

/** 
 * Allows the observer to listen only for events that originated locally or from a remote source.
 * 
 * SILENT should be used for updates that are not supposed to trigger any reaction. Remember that 
 * with great power comes great responsibility: SILENT is really for Annotorious plugins and
 * extensions ONLY! 
 */
export enum Origin { 
  
  LOCAL = 'LOCAL', 
  
  REMOTE = 'REMOTE',
  
  SILENT = 'SILENT'

}

/** Tests if this observer should be notified about this event **/
export const shouldNotify = <
  T extends Annotation,
  D extends RuntimeDraftAnnotation
>(
  observer: Pick<StoreObserver<T, D>, 'options'>,
  event: StoreChangeEvent<T, D>
) => {
  const { origin } = event;
  const { drafts, ...annotations } = event.changes;
  const { scope = 'all', ignore, annotations: annotationFilter, drafts: draftFilter } = observer.options;

  const isRelevantOrigin = observer.options.origin 
    ? observer.options.origin === origin 
    : origin !== Origin.SILENT;

  if (!isRelevantOrigin) return false;

  const has = (arg: unknown[] | undefined) => Boolean(arg?.length);

  let hasAnnotationChanges =
    has(annotations.created) || has(annotations.updated) || has(annotations.deleted);

  const hasDraftChanges =
    has(drafts.started) || has(drafts.updated) || has(drafts.canceled) ||
    has(drafts.completed) || has(drafts.promoted);

  // Body-only / target-only filtering applies to pure update events only
  if (ignore && hasAnnotationChanges && !has(annotations.created) && !has(annotations.deleted)) {
    const hasBodyChanges = annotations.updated.some(u => 
      has(u.bodiesCreated) || has(u.bodiesDeleted) || has(u.bodiesUpdated));
  
    const hasTargetChanges = annotations.updated.some(u => u.targetUpdated);

    if (ignore === Ignore.BODY_ONLY && hasBodyChanges && !hasTargetChanges)
      hasAnnotationChanges = false;

    if (ignore === Ignore.TARGET_ONLY && hasTargetChanges && !hasBodyChanges)
      hasAnnotationChanges = false;
  }

  const includeAnnotations = scope !== 'drafts' && hasAnnotationChanges;
  const includeDrafts = scope !== 'annotations' && hasDraftChanges;
  if (!includeAnnotations && !includeDrafts)
    return false;

  if (!annotationFilter && !draftFilter)
    return true;

  const affectedAnnotations = new Set([
    ...annotations.created.map(a => a.id),
    ...annotations.deleted.map(a => a.id),
    ...annotations.updated.map(({ oldValue }) => oldValue.id)
  ]);
  
  const affectedDrafts = new Set([
    ...drafts.started.map(draft => draft.draftId),
    ...drafts.updated.map(({ oldValue }) => oldValue.draftId),
    ...drafts.canceled.map(draft => draft.draftId),
    ...drafts.completed.map(draft => draft.draftId),
    ...drafts.promoted.map(({ draft }) => draft.draftId)
  ]);

  const matches = (filter: string | string[] | undefined, affected: Set<string>) => {
    if (!filter)
      return false;
    const observed = Array.isArray(filter) ? filter : [filter];
    return observed.some(id => affected.has(id));
  }

  return (includeAnnotations && matches(annotationFilter, affectedAnnotations)) ||
    (includeDrafts && matches(draftFilter, affectedDrafts));
}

export const mergeAnnotationChanges = <T extends Annotation>(
  changes: AnnotationChanges<T>,
  toMerge: AnnotationChanges<T>,
): AnnotationChanges<T> => {
  const created = new Map(changes.created.map(a => [a.id, a]));
  const deleted = new Map(changes.deleted.map(a => [a.id, a]));
  const updated = new Map(changes.updated.map(u => [u.oldValue.id, u]));

  toMerge.deleted.forEach(annotation => {
    const { id } = annotation;

    // Created and deleted within the same window: cancels out
    if (created.delete(id))
      return;

    const priorUpdate = updated.get(id);
    updated.delete(id);
    if (!deleted.has(id))
      deleted.set(id, priorUpdate ? priorUpdate.oldValue : annotation);
  });

  toMerge.created.forEach(annotation => {
    const { id } = annotation;

    if (deleted.has(id)) {
      // Delete followed by re-create (e.g. redo): net effect is an update, if anything
      const oldValue = deleted.get(id)!;
      if (!dequal(oldValue, annotation))
        updated.set(id, diffAnnotations(oldValue, annotation));
      deleted.delete(id);
    } else {
      created.set(id, annotation);
    }
  });

  toMerge.updated.forEach(update => {
    const { id } = update.oldValue;

    if (created.has(id)) {
      // Still a creation from the outside's point of view, just with the latest value
      created.set(id, update.newValue);
    } else {
      const priorUpdate = updated.get(id);
      const oldValue = priorUpdate ? priorUpdate.oldValue : update.oldValue;

      if (dequal(oldValue, update.newValue))
        updated.delete(id);
      else
        updated.set(id, priorUpdate ? diffAnnotations(oldValue, update.newValue) : update);
    }
  });

  return {
    created: [...created.values()],
    deleted: [...deleted.values()],
    updated: [...updated.values()]
  };
}

const mergeDraftChanges = <D extends RuntimeDraftAnnotation>(
  changes: DraftChanges<D>,
  toMerge: DraftChanges<D>
): DraftChanges<D> => {
  const started = new Map(changes.started.map(d => [d.draftId, d]));
  const updated = new Map(changes.updated.map(u => [u.oldValue.draftId, u]));
  const canceled = new Map(changes.canceled.map(d => [d.draftId, d]));
  const completed = new Map(changes.completed.map(d => [d.draftId, d]));
  const promoted = new Map(changes.promoted.map(p => [p.draft.draftId, p]));

  // Removes a draft from all non-terminal buckets. Returns true if the draft
  // was born in this window, i.e. the outside world never saw it.
  const drop = (id: string) => {
    const wasStarted = started.delete(id);
    updated.delete(id);
    completed.delete(id);
    return wasStarted;
  };

  toMerge.started.forEach(draft => {
    started.set(draft.draftId, draft);
  });

  toMerge.updated.forEach(update => {
    const id = update.oldValue.draftId;
    const inStarted = started.has(id);
    const inCompleted = completed.has(id);

    if (inStarted || inCompleted) {
      // Still a start and/or completion from the outside's point of view,
      // just with the latest value
      if (inStarted) started.set(id, update.newValue);
      if (inCompleted) completed.set(id, update.newValue);
    } else {
      const priorUpdate = updated.get(id);
      const oldValue = priorUpdate ? priorUpdate.oldValue : update.oldValue;

      if (dequal(oldValue, update.newValue))
        updated.delete(id);
      else
        updated.set(id, { oldValue, newValue: update.newValue });
    }
  });

  toMerge.canceled.forEach(draft => {
    const id = draft.draftId;
    const priorUpdate = updated.get(id);

    // Started and canceled within the same window: never visible outside
    if (drop(id))
      return;

    canceled.set(id, priorUpdate ? priorUpdate.oldValue : draft);
  });

  toMerge.completed.forEach(draft => {
    const id = draft.draftId;

    if (started.has(id))
      started.set(id, draft);

    updated.delete(id);
    completed.set(id, draft);
  });

  toMerge.promoted.forEach(entry => {
    // Started and promoted within the same window: the created annotation is
    // all the outside world needs to see
    if (drop(entry.draft.draftId))
      return;

    promoted.set(entry.draft.draftId, entry);
  });

  return {
    started: [...started.values()],
    updated: [...updated.values()],
    canceled: [...canceled.values()],
    completed: [...completed.values()],
    promoted: [...promoted.values()]
  };
}

/** Merges annotation and draft changes **/
export const mergeChanges = <
  T extends Annotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
>(
  changes: StoreChanges<T, D>,
  toMerge: StoreChanges<T, D>
): StoreChanges<T, D> => ({
  ...mergeAnnotationChanges(changes, toMerge),
  drafts: mergeDraftChanges(changes.drafts, toMerge.drafts)
});