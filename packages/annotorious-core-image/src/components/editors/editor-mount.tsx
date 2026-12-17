import { createMemo, omit, Show, type Component } from 'solid-js';
import type { DrawingStyleExpression, SelectorOf } from '@annotorious/core';
import type { EditorConfigOptions } from './editor';
import type { RegisteredEditor } from './editor-registry';
import type { RuntimeImageAnnotation, RuntimeImageAnnotationTarget } from '../../model';
import type { Transform } from '../transform';
import { computeStyle } from '../utils';

import './editor-mount.css';

interface EditorMountProps<T extends RuntimeImageAnnotation>
  extends Omit<EditorImplementationProps<T>, 'computedStyle'> {

  editor: RegisteredEditor;

  style?: DrawingStyleExpression<T>;

}

export interface EditorImplementationProps<T extends RuntimeImageAnnotation = RuntimeImageAnnotation> {

  annotation: T;

  transform: Transform;

  viewportScale: number;

  computedStyle?: string | undefined;

  opts?: EditorConfigOptions;

  onChange(updated: RuntimeImageAnnotationTarget<SelectorOf<T>>): void;

  onGrab?(evt: PointerEvent, handle?: string): void;

  onRelease?(evt: PointerEvent): void;

}

export const EditorMount = <T extends RuntimeImageAnnotation>(props: EditorMountProps<T> & EditorImplementationProps<T>) => {
  const editorProps = omit(props, 'editor', 'style');

  const computedStyle = createMemo(() =>
    props.style
      ? computeStyle(props.annotation, { selected: true, hovered: true }, props.style)
      : props.computedStyle);

  return (
    <Show when={props.editor} keyed>
      {Editor => <EditorImplementation {...editorProps} computedStyle={computedStyle()} opts={Editor.opts} component={Editor.component} />}
    </Show>
  )

}

const EditorImplementation = (props: EditorImplementationProps & { component: Component<EditorImplementationProps> }) => {
  const toolProps = omit(props, 'component');

  return (
    <props.component {...toolProps} />
  )

}