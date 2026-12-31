import type { AnnotationStateStore, RuntimeDraftAnnotation, StoreChangeEvent } from '@annotorious/core';
import { isImageAnnotation, type RuntimeImageAnnotation } from '../../model';
import type { ImageAnnotationStore } from '../../state';
import type { RegistryChange } from '../registry';
import type { EditorRegistry, RegisteredEditor } from './editor-registry';

export interface AnnotationEditorEntry {

  annotation: RuntimeImageAnnotation;

  editor: RegisteredEditor;

}

/**
 * Tracks which editors are in use for the current selection. An annotation keeps
 * its editor for as long as it is selected, even if an edit means that a different
 * one would match now. The editor only changes if
 * - the shape type changes
 * - the editor is removed from the registry
 * - a new editor is registered that matches the annotation
 *
 * Updates synchronously. This way, separate trackers (such as those of the edit
 * layer and the Deck.GL overlay in OpenSeadragon) see the same sequence of changes,
 * and always agree on the editors.
 */
export const createActiveEditors = <E>(
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: Pick<AnnotationStateStore<RuntimeImageAnnotation, E>, 'selection'>,
  editorRegistry: EditorRegistry,
  onChange?: (editors: AnnotationEditorEntry[]) => void
) => {
  let editableIds: string[] = [];

  let current: AnnotationEditorEntry[] = [];

  const resolveEditor = (
    annotation: RuntimeImageAnnotation,
    previous: AnnotationEditorEntry | undefined,
    { added, removed }: RegistryChange<RegisteredEditor>
  ) => {
    const canKeep = previous !== undefined &&
      previous.editor !== removed &&
      previous.annotation.target.selector.type === annotation.target.selector.type;

    if (canKeep && !added) return previous.editor;

    const match = editorRegistry.get(annotation);
    return canKeep && match !== added ? previous.editor : match;
  }

  const update = (change: RegistryChange<RegisteredEditor> = {}) => {
    const next = editableIds.flatMap(id => {
      const annotation = store.getAnnotation(id);
      if (!annotation || !isImageAnnotation(annotation)) return [];

      const previous = current.find(entry => entry.annotation.id === id);
      const editor = resolveEditor(annotation, previous, change);
      return editor ? [{ annotation, editor }] : [];
    });

    if (next.length === 0 && current.length === 0) return;

    current = next;
    onChange?.(next);
  }

  const onStoreChange = ({ changes }: StoreChangeEvent<RuntimeImageAnnotation>) => {
    const changed = [
      ...changes.created,
      ...changes.updated.map(({ newValue }) => newValue),
      ...changes.deleted
    ];

    if (changed.some(({ id }) => editableIds.includes(id)))
      update();
  }

  store.observe(onStoreChange, { scope: 'annotations' });

  const unsubscribeRegistry = editorRegistry.subscribe(update);

  const unsubscribeSelection = state.selection.subscribe(({ selected }) => {
    editableIds = selected.filter(item => item.editable).map(item => item.id);
    update();
  });

  const destroy = () => {
    store.unobserve(onStoreChange);
    unsubscribeRegistry();
    unsubscribeSelection();
  }

  return {
    destroy,
    has: (annotationId: string) => current.some(entry => entry.annotation.id === annotationId)
  };
}
