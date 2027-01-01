import { Children, useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import type { Annotation } from '@annotorious/core';
import type { DrawingMode, ImageAnnotation, ImageAnnotator } from '@annotorious/core-image';
import { createImageAnnotator } from '@annotorious/image';
import type { AnnotationLayerProps } from '../annotation-layer-props';
import { useAnnotoriousContext } from '../annotorious';
import { useIsomorphicLayoutEffect, useLatest } from '../hooks/internal/use-latest';
import { useLayerProps, type LayerDefaults } from '../hooks/internal/use-layer-props';
import { useAnnotator } from '../hooks/use-annotator';

export interface ImageAnnotationLayerProps<I extends Annotation = ImageAnnotation, E = I>
  extends AnnotationLayerProps<I, E> {

  /** The image to annotate: an <img> or <canvas>, or a component that renders one **/
  children: ReactElement;

  /** Added to the element that wraps the image and its annotations **/
  containerClassName?: string;

  /** @default true **/
  drawingEnabled?: boolean;

  /** @default 'drag' **/
  drawingMode?: DrawingMode;

}

const DEFAULTS: LayerDefaults = { drawingEnabled: true, drawingMode: 'drag' };

// The wrapper should not affect the page layout
const WRAPPER_STYLE: CSSProperties = { display: 'contents' };

const AnnotatedImage = <I extends Annotation, E>(props: ImageAnnotationLayerProps<I, E>) => {
  const wrapperRef = useRef<HTMLDivElement>(null);

  const { setAnnotator } = useAnnotoriousContext();

  const annotator = useAnnotator<ImageAnnotator<I, E>>();

  const latestProps = useLatest(props);

  // Layout effect, because its cleanup runs before React removes the image from the 
  // page: the annotator must put the image back to where React expects it.
  useIsomorphicLayoutEffect(() => {
    const image = wrapperRef.current?.querySelector<HTMLImageElement | HTMLCanvasElement>('img, canvas');
    if (!image)
      throw new Error('[@annotorious/react] <ImageAnnotationLayer> requires an <img> or <canvas> as its child');

    const anno = createImageAnnotator<I, E>(image, latestProps.current);
    setAnnotator(anno);

    return () => {
      anno.destroy();
      setAnnotator(undefined);
    };
  }, [latestProps, setAnnotator]);

  useLayerProps(annotator, props, DEFAULTS);

  const { containerClassName } = props;

  useEffect(() => {
    const classNames = containerClassName?.split(/\s+/).filter(Boolean);
    if (!annotator || !classNames) return;

    annotator.element.classList.add(...classNames);
    return () => annotator.element.classList.remove(...classNames);
  }, [annotator, containerClassName]);

  // The annotator moves the image into a container element. With a wrapper, React
  // can still insert, move and remove the elements around it.
  return (
    <div ref={wrapperRef} style={WRAPPER_STYLE}>
      {props.children}
    </div>
  );
}

/**
 * Makes the image inside it annotatable, and registers the annotator with the 
 * enclosing <Annotorious>. Mounting creates the annotator, unmounting destroys it.
 * 
 * Changing the image's `src` keeps the annotator and its annotations. Changing 
 * the image's `key` creates a new annotator.
 * 
 * Note: pass stable `style`, `filter` and `userSelectAction` functions (module-level 
 * or memoized). A new function identity re-applies them. For `style` and `filter`, this 
 * triggers a redraw. For `userSelectAction`, it re-publishes the selection, which can 
 * cause an infinite loop if `onSelectionChange` updates state in a parent component.
 * 
 * @example <ImageAnnotationLayer tool="polygon"><img src="image.jpg" /></ImageAnnotationLayer>
 */
export const ImageAnnotationLayer = <I extends Annotation = ImageAnnotation, E = I>(
  props: ImageAnnotationLayerProps<I, E>
) => (
  // A new key replaces the image element: the annotator needs to be replaced along with it
  <AnnotatedImage {...props} key={Children.only(props.children).key} />
);
