import type { Component } from 'solid-js';
import { PointTool } from './point';
import { PolygonTool } from './polygon';
import { RectangleTool } from './rectangle';
import type { DrawingTool, DrawingToolConfigOptions, DrawingToolProps } from './drawing-tool';

export type RegisteredTool = {
  
  component: Component<DrawingToolProps>;

  opts?: DrawingToolConfigOptions;

}

const REGISTERED = new Map<DrawingTool, RegisteredTool>([
  ['point', { component: PointTool }],
  ['polygon', { component: PolygonTool }],
  ['rectangle', { component: RectangleTool }]
]);

export const listDrawingTools = () => [...REGISTERED.keys()];

export const getTool = (name: string) => REGISTERED.get(name);

export const registerTool = (
  name: DrawingTool,
  component: Component<DrawingToolProps>,
  opts: DrawingToolConfigOptions = {}
) => REGISTERED.set(name, { component, opts });