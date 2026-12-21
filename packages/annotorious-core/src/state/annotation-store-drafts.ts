import type { RuntimeDraftAnnotation } from '../model';

export type DraftInput<D extends RuntimeDraftAnnotation> =
  Omit<D, 'draftId' | 'target' | 'bodies'> & {
    draftId?: string;
    target: Omit<D['target'], 'draftId'>;
    bodies?: Array<Omit<D['bodies'][number], 'draftId'>>;
  };

const prepareDraft = <D extends RuntimeDraftAnnotation>(input: DraftInput<D> | D): D => {
  const draftId = input.draftId ?? crypto.randomUUID();
  if (!draftId)
    throw new Error('Cannot add draft without a draftId');

  return {
    ...input,
    draftId,
    target: { ...input.target, draftId },
    bodies: (input.bodies ?? []).map(body => ({ ...body, draftId }))
  } as D;
}

export const createDraftStore = <D extends RuntimeDraftAnnotation>() => {
  const draftIndex = new Map<string, D>();

  // Drafts that were completed but not yet promoted or canceled
  const completedIds = new Set<string>();

  const getDrafts = (): D[] => [...draftIndex.values()];

  const getDraft = (draftId: string): D | undefined => draftIndex.get(draftId);

  const isCompleted = (draftId: string) => completedIds.has(draftId);

  const addDraft = (input: DraftInput<D>): D => {
    const draft = prepareDraft(input);
    if (draftIndex.has(draft.draftId))
      throw new Error(`Cannot add draft ${draft.draftId} - exists already`);

    draftIndex.set(draft.draftId, draft);
    return draft;
  }

  // Completion status is untouched: a completed draft stays completed when updated
  const updateDraft = (draft: D): { oldValue: D, newValue: D } => {
    const oldValue = draftIndex.get(draft.draftId);
    if (!oldValue)
      throw new Error(`Cannot update draft ${draft.draftId} - does not exist`);

    const newValue = prepareDraft(draft);
    draftIndex.set(newValue.draftId, newValue);
    return { oldValue, newValue };
  }

  const completeDraft = (draftId: string): { draft: D, changed: boolean } => {
    const draft = draftIndex.get(draftId);
    if (!draft)
      throw new Error(`Cannot complete draft ${draftId} - does not exist`);

    const changed = !completedIds.has(draftId);
    completedIds.add(draftId);
    return { draft, changed };
  }

  /** Removes a draft from the store. Used for both cancellation and promotion. */
  const clearDraft = (draftId: string): D | undefined => {
    const draft = draftIndex.get(draftId);
    if (draft) {
      draftIndex.delete(draftId);
      completedIds.delete(draftId);
    }
    return draft;
  }

  const clearDrafts = (): D[] => {
    const removed = getDrafts();
    draftIndex.clear();
    completedIds.clear();
    return removed;
  }

  return {
    addDraft,
    clearDraft,
    clearDrafts,
    completeDraft,
    getDraft,
    getDrafts,
    isCompleted,
    updateDraft
  };
}