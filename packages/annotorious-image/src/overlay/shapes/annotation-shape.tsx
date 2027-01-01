import { createMemo } from 'solid-js';
import type { AnnotationState, DrawingStyleExpression, RuntimeAnnotation } from '@annotorious/core';
import { computeStyle, type RuntimeImageAnnotation, type Shape } from '@annotorious/core-image';
import { ShapeElement } from './shape-element';

interface AnnotationShapeProps {

  annotation: RuntimeImageAnnotation;

  state: AnnotationState;

  style?: DrawingStyleExpression<RuntimeAnnotation> | undefined;

  viewportScale: number;

}

/**
 * An annotation, rendered as a pair of SVG elements: `.a9s-outer` and
 * `.a9s-inner`. With a `style`, the inner element gets the computed style
 * inline, and the outer element is hidden.
 */
export const AnnotationShape = (props: AnnotationShapeProps) => {
  const computedStyle = createMemo(() => props.style
    ? computeStyle(props.annotation, props.state, props.style)
    : undefined);

  return (
    <g
      class={['a9s-annotation', {
        hovered: props.state.hovered,
        selected: props.state.selected
      }]}
      data-id={props.annotation.id}>
      <ShapeElement
        shape={props.annotation.target.selector}
        class="a9s-outer"
        style={computedStyle() ? 'display:none;' : undefined}
        viewportScale={props.viewportScale} />

      <ShapeElement
        shape={props.annotation.target.selector}
        class="a9s-inner"
        style={computedStyle()}
        viewportScale={props.viewportScale} />
    </g>
  )

}

interface DraftShapeProps {

  draftId: string;

  shape: Shape;

  viewportScale: number;

}

/** A draft (e.g. a shape a remote peer is drawing), with default styling only **/
export const DraftShape = (props: DraftShapeProps) => (
  <g class="a9s-annotation a9s-draft" data-draft-id={props.draftId}>
    <ShapeElement shape={props.shape} class="a9s-outer" viewportScale={props.viewportScale} />
    <ShapeElement shape={props.shape} class="a9s-inner" viewportScale={props.viewportScale} />
  </g>
)
