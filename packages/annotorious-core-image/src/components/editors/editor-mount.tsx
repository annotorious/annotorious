import { createMemo, omit, Show, type Component } from 'solid-js';
import type { AnnotationState, DrawingStyleExpression, SelectorOf } from '@annotorious/core';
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

  /** Passed to the style function as `state.custom` **/
  customState?: unknown;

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
  const editorProps = omit(props, 'editor', 'style', 'customState');

  const computedStyle = createMemo(() => {
    if (!props.style) return props.computedStyle;

    const custom = props.customState;

    const state: AnnotationState = {
      ...(custom === undefined ? {} : { custom }),
      selected: true,
      hovered: true
    };

    return computeStyle(props.annotation, state, props.style);
  });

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