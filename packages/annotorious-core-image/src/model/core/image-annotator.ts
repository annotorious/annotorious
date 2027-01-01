import type { Component } from 'solid-js';
import type { Annotator } from '@annotorious/core';
import type { ImageAnnotation, RuntimeImageAnnotation } from './image-annotation';
import type {
  DrawingMode,
  DrawingTool,
  DrawingToolConfigOptions,
  DrawingToolProps,
  EditorConfigOptions,
  EditorImplementationProps,
  EditorMatchExpression
} from '../../components';
import type { ImageTransform, IsVisible } from '../../state';

export interface ImageAnnotator<
  I extends ImageAnnotation = ImageAnnotation,
  E = I
> extends Annotator<RuntimeImageAnnotation, E> {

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
   * Tracks which annotations and drafts are hidden through `setFilter` and `setVisible`, whether
   * or not they are in the viewport. The callback receives a test function, first for the 
   * current state, then whenever it may have changed.
   */
  observeAnnotationFilter(onChange: (isVisible: IsVisible) => void): () => void;

  /**
   * Tracks the position, scale and orientation of an image on screen, e.g. to render your own
   * graphics on top of it. `source` is the annotation target's `source`, and may be undefined 
   * if there is only one image.
   * 
   * The transform maps image coordinates to CSS pixels in the annotation layer. To use it, 
   * position your element at the top left of `anno.element` or, with OpenSeadragon, inside 
   * `viewer.canvas`. It is undefined while the image is not on screen.
   */
  observeImageTransform(
    source: string | undefined, 
    onChange: (transform: ImageTransform | undefined) => void
  ): () => void;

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
