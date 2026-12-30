import { createMemo } from 'solid-js';
import type { AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type { ImageAnnotationStore } from '../state';
import type { RuntimeImageAnnotation } from '../model';
import { createEditableAnnotations } from './create-editable-annotations';
import { createRegistrySignal } from './create-registry-signal';
import type { EditorRegistry, RegisteredEditor } from '../components';

export interface AnnotationEditorEntry {

  annotation: RuntimeImageAnnotation;

  editor: RegisteredEditor;

}

export const createEditors = <E>(
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: AnnotationStateStore<RuntimeImageAnnotation, E>,
  editorRegistry: EditorRegistry
) => {
  const getEditor = createRegistrySignal(editorRegistry);

  const editable = createEditableAnnotations(store, state);

  const editors = createMemo<AnnotationEditorEntry[]>(() => editable().flatMap(annotation => {
    const editor = getEditor(annotation.target.selector.type);
    return editor ? [{ annotation, editor }] : [];
  }));

  return editors;
}
