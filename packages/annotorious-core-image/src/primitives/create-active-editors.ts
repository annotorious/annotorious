import { createSignal, onCleanup, type Accessor } from 'solid-js';
import type { AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type { ImageAnnotationStore } from '../state';
import type { RuntimeImageAnnotation } from '../model';
import { buildActiveEditors, type AnnotationEditorEntry, type EditorRegistry } from '../components';

/** The editable annotations that have an editor, along with that editor **/
export const createActiveEditors = <E>(
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: AnnotationStateStore<RuntimeImageAnnotation, E>,
  editorRegistry: EditorRegistry
): Accessor<AnnotationEditorEntry[]> => {
  const [editors, setEditors] = createSignal<AnnotationEditorEntry[]>([], { ownedWrite: true });

  const activeEditors = buildActiveEditors(store, state, editorRegistry, setEditors);

  onCleanup(activeEditors.destroy);

  return editors;
}
