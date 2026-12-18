import type { RuntimeDraftAnnotation } from '../model';

type DraftInput<D extends RuntimeDraftAnnotation> =
  Omit<D, 'draftId' | 'target' | 'bodies'> & {
    draftId?: string;
    target: Omit<D['target'], 'draftId'>;
    bodies?: Array<Omit<D['bodies'][number], 'draftId'>>;
  };

const normalizeDraft = <D extends RuntimeDraftAnnotation>(draft: D): D => ({
  ...draft,
  target: {
    ...draft.target,
    draftId: draft.draftId
  },
  bodies: draft.bodies.map(body => ({
    ...body,
    draftId: draft.draftId
  }))
}) as D;

const prepareDraft = <D extends RuntimeDraftAnnotation>(input: DraftInput<D> | D): D => {
  const draftId = input.draftId ?? crypto.randomUUID();
  if (!draftId)
    throw new Error('Cannot add draft without a draftId');

  return normalizeDraft({
    ...input,
    draftId,
    target: {
      ...input.target,
      draftId
    },
    bodies: (input.bodies ?? []).map(body => ({
      ...body,
      draftId
    }))
  } as D);
}

export const createDraftStore = <D extends RuntimeDraftAnnotation>() => {
  const draftIndex = new Map<string, D>();
  const completedDraftIds = new Set<string>();
  const getDrafts = (): D[] => [...draftIndex.values()];

  const getDraft = (draftId: string): D | undefined => draftIndex.get(draftId);

  const addDraft = (input: DraftInput<D>): D => {
    const draft = prepareDraft(input);
    if (draftIndex.has(draft.draftId))
      throw new Error(`Cannot add draft ${draft.draftId} - exists already`);

    draftIndex.set(draft.draftId, draft);
    return draft;
  }

  const updateDraft = (draft: D): D => {
    const oldValue = draftIndex.get(draft.draftId);
    if (!oldValue)
      throw new Error(`Cannot update draft ${draft.draftId} - does not exist`);

    const updated = prepareDraft(draft);
    draftIndex.set(updated.draftId, updated);
    return updated;
  }

  const completeDraft = (draftId: string): D => {
    const draft = draftIndex.get(draftId);
    if (!draft)
      throw new Error(`Cannot complete draft ${draftId} - does not exist`);
    if (completedDraftIds.has(draftId))
      throw new Error(`Cannot complete draft ${draftId} - already completed`);
    completedDraftIds.add(draftId);
    return draft;
  }

  const isDraftCompleted = (draftId: string) => completedDraftIds.has(draftId);

  const takeDraft = (draftId: string): D | undefined => {
    const draft = draftIndex.get(draftId);
    if (draft) {
      draftIndex.delete(draftId);
      completedDraftIds.delete(draftId);
    }
    return draft;
  }

  const deleteDraft = (draftId: string): D | undefined => takeDraft(draftId);

  const clearDrafts = (): D[] => {
    const removed = getDrafts();
    draftIndex.clear();
    completedDraftIds.clear();
    return removed;
  }

  return {
    addDraft,
    getDrafts,
    clearDrafts,
    completeDraft,
    deleteDraft,
    getDraft,
    isDraftCompleted,
    takeDraft,
    updateDraft
  };
}
