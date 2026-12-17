import type { Component } from 'solid-js';
import type { EditorConfigOptions } from './editor';
import type { Shape, ShapeType } from '../../model';
import { RectangleEditor } from './rectangle';
import { PolygonEditor } from './polygon';
import { PointEditor } from './point';
import type { EditorImplementationProps } from './editor-mount';

export type RegisteredEditor = {
  
  component: Component<EditorImplementationProps>;

  opts?: EditorConfigOptions;

}

// TODO: lookup by annotation!
const REGISTERED = new Map<ShapeType, RegisteredEditor>([
  ['POINT', { component: PointEditor }],
  ['POLYGON', { component: PolygonEditor }],
  ['RECTANGLE', { component: RectangleEditor }]
]);

export const getEditor = (shape: Shape) => REGISTERED.get(shape.type);

export const registerEditor = (
  shapeType: ShapeType,
  component: Component<EditorImplementationProps>,
  opts: EditorConfigOptions = {}
) => REGISTERED.set(shapeType, { component, opts });