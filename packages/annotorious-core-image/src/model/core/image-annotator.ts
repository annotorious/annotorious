import type { Component } from 'solid-js';
import type { Annotator } from '@annotorious/core';
import type {
  DrawingMode,
  DrawingTool,
  DrawingToolConfigOptions,
  DrawingToolProps,
  EditorConfigOptions,
  EditorImplementationProps
} from '../../components';
import type { ImageAnnotation, RuntimeImageAnnotation } from './image-annotation';
import type { ShapeType } from './shape';

/**
 * Annotator interface for images - to be implemented by all image annotation
 * packages. Adds drawing, and support for custom drawing tools and shape editors.
 *
 * @typeParam I - Annotation data model
 * @typeParam E - External representation used by the public API
 */
export interface ImageAnnotator<
  I extends ImageAnnotation = ImageAnnotation,
  E = I
> extends Annotator<RuntimeImageAnnotation, E> {

  /** The element that contains the image and the annotation layer **/
  element: HTMLElement;

  /** Cancels the shape the user is currently drawing, if any **/
  cancelDrawing(): void;

  getDrawingTool(): string;

  isDrawingEnabled(): boolean;

  listDrawingTools(): string[];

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
   * Registers the editor for a shape type for this annotator, and returns a
   * function that removes it again. Registering an editor for a shape type that
   * already has one replaces it, until the new one is removed.
   */
  registerShapeEditor(
    shapeType: ShapeType,
    component: Component<EditorImplementationProps>,
    opts?: EditorConfigOptions
  ): () => void;

  setDrawingEnabled(enabled: boolean): void;

  setDrawingMode(mode: DrawingMode): void;

  setDrawingTool(name: DrawingTool): void;

}

/** Helper: any image annotator, regardless of its annotation data model or format adapter **/
export type AnyImageAnnotator = ImageAnnotator<any, any>;
