import type { Component } from 'solid-js';
import type { ShapeType } from '../../model';
import { createRegistry, type Registry } from '../registry';
import type { EditorConfigOptions } from './editor';
import { RectangleEditor } from './rectangle';
import { MultiPolygonEditor } from './multi-polygon';
import { PolygonEditor } from './polygon';
import { PointEditor } from './point';
import type { EditorImplementationProps } from './editor-mount';

export type RegisteredEditor = {
  
  component: Component<EditorImplementationProps>;

  opts?: EditorConfigOptions;

}

// TODO: lookup by annotation!
export type EditorRegistry = Registry<ShapeType, RegisteredEditor>;

/** The shape editors of one annotator, starting with the built-in ones **/
export const createEditorRegistry = (): EditorRegistry =>
  createRegistry<ShapeType, RegisteredEditor>([
    ['MULTIPOLYGON', { component: MultiPolygonEditor }],
    ['POINT', { component: PointEditor }],
    ['POLYGON', { component: PolygonEditor }],
    ['RECTANGLE', { component: RectangleEditor }]
  ]);
