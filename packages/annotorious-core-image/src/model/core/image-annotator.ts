import type { Component } from 'solid-js';
import type { Annotation, Annotator, RuntimeOf } from '@annotorious/core';
import type { ImageAnnotation } from './image-annotation';
import type {
  DrawingMode,
  DrawingTool,
  DrawingToolConfigOptions,
  DrawingToolProps,
  EditorConfigOptions,
  EditorImplementationProps,
  EditorMatchExpression
} from '../../components';

/**
 * Annotators for images can store any type of annotation, but display and edit only image 
 * annotations. They ignore everything else, so that plugins can add their own types.
 * 
 * @typeParam I - Internal data model. Use a union if there are different types of annotations,
 * e.g. `ImageAnnotation | MyAnnotation`.
 * @typeParam E - External representation, if the annotator has a format adapter
 */
export interface ImageAnnotator<
  I extends Annotation = ImageAnnotation,
  E = I
> extends Annotator<RuntimeOf<I>, E> {

  element: HTMLElement;

  cancelDrawing(): void;

  getDrawingTool(): string;

  isDrawingEnabled(): boolean;

  listDrawingTools(): string[];

  /**
   * Tracks the bounding box of an annotation in the browser window (like
   * `Element.getBoundingClientRect`), e.g. to position a popup next to it.
   */
  observeAnnotationClientBounds(id: string, onChange: (bounds: DOMRect | undefined) => void): () => void;

  /**
   * Registers a drawing tool for this annotator, and returns a function that
   * removes it again. Registering an existing name replaces that tool, until
   * the new one is removed.
   */
  registerDrawingTool(
    name: DrawingTool,
    component: Component<DrawingToolProps>,
    opts?: DrawingToolConfigOptions
  ): () => void;

  /**
   * Registers a shape editor for this annotator, and returns a function that
   * removes it again.
   *
   * The first argument is either a shape type, or a function that decides whether
   * the editor applies to that annotation. If more than one editor matches, the one
   * registered last wins. Therefore, register general editors before specific ones.
   * Removing an editor restores the one that matches next, if any.
   *
   * An annotation keeps its editor while it is selected, even if an edit changes
   * the result of the match function. The editor is only looked up again if the
   * shape type changes, the editor is removed, or a new matching one is registered.
   */
  registerShapeEditor(
    match: EditorMatchExpression,
    component: Component<EditorImplementationProps>,
    opts?: EditorConfigOptions
  ): () => void;

  setDrawingEnabled(enabled: boolean): void;

  setDrawingMode(mode: DrawingMode): void;

  setDrawingTool(name: DrawingTool): void;

  /**
   * Enables or disables modal selection mode, see `modalSelect` init option.
   * Does not change the current selection.
   */
  setModalSelect(enabled: boolean): void;

}

export type AnyImageAnnotator = ImageAnnotator<any, any>;
