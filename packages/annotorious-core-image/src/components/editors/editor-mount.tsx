import { createMemo, omit, Show, type Component } from 'solid-js';
import type { DrawingStyleExpression, SelectorOf } from '@annotorious/core';
import type { EditorConfigOptions } from './editor';
import type { RegisteredEditor } from './editor-registry';
import type { Bounds, RuntimeImageAnnotation, RuntimeImageAnnotationTarget } from '../../model';
import { createSnapHelper, type SnapHelper, type Snapper } from '../../snapping';
import type { Transform } from '../transform';
import { computeStyle, createKeyPressed, SNAP_BYPASS_KEY } from '../utils';

import './editor-mount.css';

interface EditorMountProps<T extends RuntimeImageAnnotation>
  extends Omit<EditorImplementationProps<T>, 'snap'> {

  editor: RegisteredEditor;

  style?: DrawingStyleExpression<T>;

  snapper?: Snapper | undefined;

  /** The annotations on the current image that may serve as snap targets. **/
  snapCandidates?: ((bounds: Bounds) => RuntimeImageAnnotationTarget[]) | undefined;

}

export interface EditorImplementationProps<T extends RuntimeImageAnnotation = RuntimeImageAnnotation> {

  annotation: T;

  transform: Transform;

  viewportScale: number;

  computedStyle?: string | undefined;

  opts?: EditorConfigOptions;

  /**
   * Snapping, bound to this editor. Pass it on to the `Editor` component,
   * along with `getHandlePoints`.
   */
  snap: SnapHelper;

  onChange(updated: RuntimeImageAnnotationTarget<SelectorOf<T>>): void;

  onGrab?(evt: PointerEvent, handle?: string): void;

  onRelease?(evt: PointerEvent): void;

}

export const EditorMount = <T extends RuntimeImageAnnotation>(props: EditorMountProps<T>) => {
  const editorProps = omit(props, 'editor', 'style', 'snapper', 'snapCandidates');

  const computedStyle = createMemo(() =>
    props.style
      ? computeStyle(props.annotation, { selected: true, hovered: true }, props.style)
      : props.computedStyle);

  const bypassSnapping = createKeyPressed(SNAP_BYPASS_KEY);

  const snap = createSnapHelper({
    snapper: () => props.snapper,
    viewportScale: () => props.viewportScale,
    getIntersecting: bounds => props.snapCandidates?.(bounds) ?? [],
    exclude: () => props.annotation.id,
    enabled: () => !bypassSnapping()
  });

  return (
    <Show when={props.editor} keyed>
      {Editor => (
        <EditorImplementation
          {...editorProps}
          computedStyle={computedStyle()}
          snap={snap}
          opts={Editor.opts}
          component={Editor.component} />
      )}
    </Show>
  )

}

const EditorImplementation = (props: EditorImplementationProps & { component: Component<EditorImplementationProps> }) => {
  const toolProps = omit(props, 'component');

  return (
    <props.component {...toolProps} />
  )

}
