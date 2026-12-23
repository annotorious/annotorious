import type { AnnotationTarget, User } from '@annotorious/core';

/**
 * Shape edits by the creator within this period after creation are
 * considered part of the creation, not modifications.
 */
export const MODIFICATION_GRACE_PERIOD_MS = 10 * 60 * 1000;

/**
 * Sets `modified` and `modifiedBy` on an edited target, unless the edit is by
 * the target's creator within the grace period after creation.
 */
export const stampTargetEdit = <T extends AnnotationTarget<unknown, User>>(
  target: T,
  user: User,
  now = new Date()
): T => {
  const created = target.created ? Date.parse(target.created) : NaN;

  const isCreatorWithinGracePeriod =
    target.creator?.id === user.id &&
    !isNaN(created) &&
    now.getTime() - created <= MODIFICATION_GRACE_PERIOD_MS;

  return isCreatorWithinGracePeriod
    ? target
    : { ...target, modified: now.toISOString(), modifiedBy: user };
}
