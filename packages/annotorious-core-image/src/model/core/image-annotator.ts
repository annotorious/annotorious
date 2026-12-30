import type { Component } from 'solid-js';
import type { Annotator } from '@annotorious/core';
import type { ImageAnnotation, RuntimeImageAnnotation } from './image-annotation';
import type { ShapeType } from './shape';
import type {
  DrawingMode,
  DrawingTool,
  DrawingToolConfigOptions,
  DrawingToolProps,
  EditorConfigOptions,
  EditorImplementationProps
} from '../../components';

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

export type AnyImageAnnotator = ImageAnnotator<any, any>;
