import { dequal } from 'dequal/lite';
import type { Annotation, AnnotationTarget, RuntimeAnnotationBody, User } from '../model';
import type { Update } from '../state';

// Returns all users listed as creators or modifiers in any part of this annotation.
export const getContributors = (annotation: Annotation): User[] => {
  const { creator, modifiedBy } = annotation.target;

  const all = [
    creator,
    modifiedBy,
    ...annotation.bodies.flatMap(b => [b.creator, b.modifiedBy])
  ].filter((u): u is User => Boolean(u));

  return [...new Map(all.map(u => [u.id, u])).values()];
}

export type CreateBodyPayload = Omit<
  RuntimeAnnotationBody,
  'id' | 'created' | 'creator' | 'annotationId'
>;

export interface CreateBodyOptions {

  created?: string;

  creator?: User;

}

// Shorthand/helper for creating a new annotation body
export const createBody = (
  annotationOrId: string | Annotation,
  payload: CreateBodyPayload,
  options: CreateBodyOptions = {}
): RuntimeAnnotationBody => ({
  ...payload,
  id: crypto.randomUUID(),
  created: options.created ?? new Date().toISOString(),
  ...(options.creator === undefined ? {} : { creator: options.creator }),
  annotationId: typeof annotationOrId === 'string' ? annotationOrId : annotationOrId.id
});

// Edits by the creator within this period after creation are considered
// part of the creation, not modifications.
const GRACE_PERIOD_MS = 10 * 60 * 1000;

// Sets `modified` and `modifiedBy` on an edited target, unless the edit is by
// the target's creator within the grace period after creation.
export const applyModified = <T extends AnnotationTarget<unknown, User>>(
  target: T,
  user: User,
  now = new Date()
): T => {
  const created = target.created ? Date.parse(target.created) : NaN;

  const isCreatorWithinGracePeriod =
    target.creator?.id === user.id &&
    !isNaN(created) &&
    now.getTime() - created <= GRACE_PERIOD_MS;

  return isCreatorWithinGracePeriod
    ? target
    : { ...target, modified: now.toISOString(), modifiedBy: user };
}

const getAddedBodies = (oldValue: Annotation, newValue: Annotation) => {
  const oldBodyIds = new Set(oldValue.bodies.map(b => b.id));
  return newValue.bodies.filter(b => !oldBodyIds.has(b.id));
}

const getRemovedBodies = (oldValue: Annotation, newValue: Annotation) => {
  const newBodyIds = new Set(newValue.bodies.map(b => b.id));
  return oldValue.bodies.filter(b => !newBodyIds.has(b.id));
}

const getChangedBodies = (oldValue: Annotation, newValue: Annotation) =>
  newValue.bodies
    .map(newBody => {
      const oldBody = oldValue.bodies.find(b => b.id === newBody.id);
      return { newBody, oldBody: oldBody && !dequal(oldBody, newBody) ? oldBody : undefined }
    })
    .filter(({ oldBody }) => oldBody)
    .map(({ oldBody, newBody }) => ({ oldBody: oldBody!, newBody }));

const hasTargetChanged = (oldValue: Annotation, newValue: Annotation) =>
  !dequal(oldValue.target, newValue.target);

export const diffAnnotations = <T extends Annotation = Annotation>(oldValue: T, newValue: T): Update<T> => {
  const bodiesCreated = getAddedBodies(oldValue, newValue);
  const bodiesDeleted = getRemovedBodies(oldValue, newValue);
  const bodiesUpdated = getChangedBodies(oldValue, newValue);

  return {
    oldValue,
    newValue,
    ...(bodiesCreated.length > 0 ? { bodiesCreated } : {}),
    ...(bodiesDeleted.length > 0 ? { bodiesDeleted } : {}),
    ...(bodiesUpdated.length > 0 ? { bodiesUpdated } : {}),
    ...(hasTargetChanged(oldValue, newValue)
      ? { targetUpdated: { oldTarget: oldValue.target, newTarget: newValue.target } }
      : {})
  }
}
