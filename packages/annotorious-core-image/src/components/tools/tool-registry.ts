import type { Component } from 'solid-js';
import { createRegistry, type Registry } from '../registry';
import { PointTool } from './point';
import { PolygonTool } from './polygon';
import { RectangleTool } from './rectangle';
import type { DrawingTool, DrawingToolConfigOptions, DrawingToolProps } from './drawing-tool';

export type RegisteredTool = {
  
  component: Component<DrawingToolProps>;

  opts?: DrawingToolConfigOptions;

}

export type ToolRegistry = Registry<DrawingTool, RegisteredTool>;

export const DEFAULT_DRAWING_TOOL: DrawingTool = 'rectangle';

/** The drawing tools of one annotator, starting with the built-in ones **/
export const createToolRegistry = (): ToolRegistry =>
  createRegistry<DrawingTool, RegisteredTool>([
    ['point', { component: PointTool }],
    ['polygon', { component: PolygonTool }],
    ['rectangle', { component: RectangleTool }]
  ]);
