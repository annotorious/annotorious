import { createSignal, onCleanup, type Accessor } from 'solid-js';
import type { AnnotationStateStore, RuntimeAnnotation } from '@annotorious/core';
import type { ImageAnnotationStore } from '../state';
import { buildActiveEditors, type AnnotationEditorEntry, type EditorRegistry } from '../components';

/** The editable annotations that have an editor, along with that editor **/
export const createActiveEditors = <I extends RuntimeAnnotation, E>(
  store: ImageAnnotationStore<I>,
  state: AnnotationStateStore<I, E>,
  editorRegistry: EditorRegistry
): Accessor<AnnotationEditorEntry[]> => {
  const [editors, setEditors] = createSignal<AnnotationEditorEntry[]>([], { ownedWrite: true });

  const activeEditors = buildActiveEditors(store, state, editorRegistry, setEditors);

  onCleanup(activeEditors.destroy);

  return editors;
}
