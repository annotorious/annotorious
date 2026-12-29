import type { Component } from 'solid-js';
import type { ShapeType } from '../model';
import type { DrawingTool, DrawingToolConfigOptions, DrawingToolProps } from './tools';
import type { EditorConfigOptions, EditorImplementationProps } from './editors';

/**
 * An annotator that supports custom drawing tools and shape editors. All image
 * annotators do. Plugins that only add tools or editors should ask for a
 * `ToolHost`, rather than a specific annotator.
 */
export interface ToolHost {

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

}
