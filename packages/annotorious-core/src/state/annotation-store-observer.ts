import { dequal } from 'dequal/lite';
import type { Annotation, RuntimeDraftAnnotation } from '../model/annotation';
import { diffAnnotations } from '../utils/annotation-utils';

export interface ChangeSet<
  T,
  U extends { oldValue: T, newValue: T } = { oldValue: T, newValue: T }
> {

  created?: T[];

  deleted?: T[];

  updated?: U[];

}

export interface Update<T extends Annotation> {

  oldValue: T;

  newValue: T;

  bodiesCreated?: Array<T['bodies'][number]>;

  bodiesDeleted?: Array<T['bodies'][number]>;

  bodiesUpdated?: Array<{ oldBody: T['bodies'][number], newBody: T['bodies'][number] }>;

  targetUpdated?: { oldTarget: T['target'], newTarget: T['target'] };

}

/** Interface for listening to changes in the annotation store **/
export interface StoreObserver<
  T extends Annotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> {

  onChange: { (event: StoreChangeEvent<T, D>): void };

  options: StoreObserveOptions;

}

export interface AnnotationPromotion<T extends Annotation> {

  draftId: string;

  annotation: T;

}

export type DraftChangeSet<D extends RuntimeDraftAnnotation> = ChangeSet<D> & {
  completed?: D[];
};

export type StoreChangeSet<
  T extends Annotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> = ChangeSet<T, Update<T>> & { drafts: DraftChangeSet<D> };

export interface StoreChangeEvent<
  T extends Annotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> {

  origin: Origin;

  changes: StoreChangeSet<T, D>;

  /** Links a promoted draft to the annotation that was created */
  promotion?: AnnotationPromotion<T>;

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
    has(annotations.created) || has(annotations.deleted) || has(annotations.updated);
  const hasDraftChanges =
    has(drafts.created) || has(drafts.deleted) || has(drafts.updated) || has(drafts.completed);

  if (scope === 'all' && !hasAnnotationChanges && !hasDraftChanges && !annotationFilter && !draftFilter)
    return true;

  if (ignore && hasAnnotationChanges) {
    if (!has(annotations.created) && !has(annotations.deleted)) {
      const hasBodyChanges =
        annotations.updated?.some(u => has(u.bodiesCreated) || has(u.bodiesDeleted) || has(u.bodiesUpdated));
    
      const hasTargetChanges = 
        annotations.updated?.some(u => u.targetUpdated);

      if (ignore === Ignore.BODY_ONLY && hasBodyChanges && !hasTargetChanges)
        hasAnnotationChanges = false;

      if (ignore === Ignore.TARGET_ONLY && hasTargetChanges && !hasBodyChanges)
        hasAnnotationChanges = false;
    }
  }

  const includeAnnotations = scope !== 'drafts' && hasAnnotationChanges;
  const includeDrafts = scope !== 'annotations' && hasDraftChanges;
  if (!includeAnnotations && !includeDrafts)
    return false;

  if (!annotationFilter && !draftFilter)
    return true;

  const affectedAnnotations = new Set([
    ...(annotations.created || []).map(a => a.id),
    ...(annotations.deleted || []).map(a => a.id),
    ...(annotations.updated || []).map(({ oldValue }) => oldValue.id)
  ]);
  
  const affectedDrafts = new Set([
    ...(drafts.created || []).map(draft => draft.draftId),
    ...(drafts.deleted || []).map(draft => draft.draftId),
    ...(drafts.updated || []).map(({ oldValue }) => oldValue.draftId),
    ...(drafts.completed || []).map(draft => draft.draftId)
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

const mergeById = <T, U extends { oldValue: T, newValue: T }>(
  changes: ChangeSet<T, U>,
  toMerge: ChangeSet<T, U>,
  getId: (value: T) => string,
  mergeUpdate: (oldValue: T, newValue: T) => U
) => {
  const created = new Map((changes.created || []).map(value => [getId(value), value]));
  const deleted = new Map((changes.deleted || []).map(value => [getId(value), value]));
  const updated = new Map((changes.updated || []).map(update => [getId(update.oldValue), update]));

  (toMerge.deleted || []).forEach(value => {
    const id = getId(value);
    if (created.delete(id))
      return;

    const priorUpdate = updated.get(id);
    updated.delete(id);
    if (!deleted.has(id))
      deleted.set(id, priorUpdate ? priorUpdate.oldValue : value);
  });

  (toMerge.created || []).forEach(value => {
    const id = getId(value);
    if (deleted.has(id)) {
      const oldValue = deleted.get(id)!;
      if (!dequal(oldValue, value))
        updated.set(id, mergeUpdate(oldValue, value));
      deleted.delete(id);
    } else {
      created.set(id, value);
    }
  });

  (toMerge.updated || []).forEach(update => {
    const id = getId(update.oldValue);
    if (created.has(id)) {
      created.set(id, update.newValue);
    } else {
      const priorUpdate = updated.get(id);
      const oldValue = priorUpdate ? priorUpdate.oldValue : update.oldValue;
      if (dequal(oldValue, update.newValue)) {
        updated.delete(id);
      } else {
        updated.set(id, priorUpdate ? mergeUpdate(oldValue, update.newValue) : update);
      }
    }
  });

  return {
    created: [...created.values()],
    deleted: [...deleted.values()],
    updated: [...updated.values()]
  };
}

/** Merges annotation and draft changes. */
export function mergeChanges<T extends Annotation, D extends RuntimeDraftAnnotation>(
  changes: StoreChangeSet<T, D>, toMerge: StoreChangeSet<T, D>
): StoreChangeSet<T, D>;

export function mergeChanges<T extends Annotation, D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation>(
  changes: ChangeSet<T, Update<T>> & { drafts?: DraftChangeSet<D> },
  toMerge: ChangeSet<T, Update<T>> & { drafts?: DraftChangeSet<D> }
): ChangeSet<T, Update<T>> & { drafts?: DraftChangeSet<D> };

export function mergeChanges<T extends Annotation, D extends RuntimeDraftAnnotation>(
  changes: ChangeSet<T, Update<T>> & { drafts?: DraftChangeSet<D> },
  toMerge: ChangeSet<T, Update<T>> & { drafts?: DraftChangeSet<D> }
): ChangeSet<T, Update<T>> & { drafts?: DraftChangeSet<D> } {
  const annotations = mergeById<T, Update<T>>(changes, toMerge, annotation => annotation.id, diffAnnotations);

  if (!changes.drafts && !toMerge.drafts)
    return annotations;

  const drafts = mergeById<D, { oldValue: D, newValue: D }>(
    changes.drafts || {},
    toMerge.drafts || {},
    draft => draft.draftId,
    (oldValue, newValue) => ({ oldValue, newValue })
  );

  const completed = [...(changes.drafts?.completed || []), ...(toMerge.drafts?.completed || [])];
  return { ...annotations, drafts: { ...drafts, ...(completed.length ? { completed } : {}) } };
}