import { createSignal, onCleanup } from 'solid-js';
import type { RuntimeDraftAnnotation, StoreChangeEvent } from '@annotorious/core';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';

type Store = ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

/**
 * Wraps the store handed to the drawing tool, to track the drafts the tool
 * is currently drawing. The tool renders those itself (as a rubberband
 * shape), so the annotation layer skips them. All other drafts - drafts
 * from remote peers, completed drafts that await promotion under
 * `draftPromotion: 'controlled'`, or drafts added by the host
 * application - render in the annotation layer.
 */
export const createToolStore = (store: Store) => {
  const ids = new Set<string>();

  const [drawing, setDrawing] = createSignal<ReadonlySet<string>>(new Set(), { ownedWrite: true });

  const add = (draftId: string) => {
    ids.add(draftId);
    setDrawing(new Set(ids));
  }

  const remove = (draftId: string) => {
    if (ids.delete(draftId))
      setDrawing(new Set(ids));
  }

  // Drafts may be canceled or promoted outside the tool, too (e.g. store.clear())
  const onChange = ({ changes }: StoreChangeEvent<RuntimeImageAnnotation, RuntimeDraftAnnotation>) => {
    changes.drafts.canceled.forEach(draft => remove(draft.draftId));
    changes.drafts.promoted.forEach(({ draft }) => remove(draft.draftId));
  }

  store.observe(onChange, { scope: 'drafts' });
  onCleanup(() => store.unobserve(onChange));

  const toolStore: Store = {
    ...store,
    startDraft: (...args: Parameters<Store['startDraft']>) => {
      const draft = store.startDraft(...args);
      add(draft.draftId);
      return draft;
    },
    completeDraft: (...args: Parameters<Store['completeDraft']>) => {
      remove(args[0]);
      return store.completeDraft(...args);
    }
  };

  return { drawing, toolStore };
}
