import { createMemo } from 'solid-js';
import type { AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type { ImageAnnotationStore } from '../state';
import type { RuntimeImageAnnotation } from '../model';
import { createEditableAnnotations } from './create-editable-annotations';
import { getEditor, type RegisteredEditor } from '../components';

export interface AnnotationEditorEntry {

  annotation: RuntimeImageAnnotation;

  editor: RegisteredEditor;

}

export const createEditors = <E>(
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: AnnotationStateStore<RuntimeImageAnnotation, E>
) => {
  const editable = createEditableAnnotations(store, state);

  const editors = createMemo<AnnotationEditorEntry[]>(() => editable().flatMap(annotation => {
    const editor = getEditor(annotation.target.selector);
    return editor ? [{ annotation, editor }] : [];
  }));

  return editors;
}
