import type { Component } from 'solid-js';
import type { RuntimeImageAnnotation, ShapeType } from '../../model';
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

/** Which annotations an editor applies to: a shape type, or a function that decides **/
export type EditorMatchExpression = ShapeType | ((annotation: RuntimeImageAnnotation) => boolean);

/** Editors are registered with an `EditorMatch`, and looked up by annotation **/
export type EditorRegistry = Registry<EditorMatchExpression, RegisteredEditor, RuntimeImageAnnotation>;

const matchesAnnotation = (match: EditorMatchExpression, annotation: RuntimeImageAnnotation) =>
  typeof match === 'function' ? match(annotation) : match === annotation.target.selector.type;

/** The shape editors of one annotator, starting with the built-in ones **/
export const createEditorRegistry = (): EditorRegistry =>
  createRegistry<EditorMatchExpression, RegisteredEditor, RuntimeImageAnnotation>([
    ['MULTIPOLYGON', { component: MultiPolygonEditor }],
    ['POINT', { component: PointEditor }],
    ['POLYGON', { component: PolygonEditor }],
    ['RECTANGLE', { component: RectangleEditor }]
  ], matchesAnnotation);
