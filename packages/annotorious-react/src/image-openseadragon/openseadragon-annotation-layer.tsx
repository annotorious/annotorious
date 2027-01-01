import type { LifecycleEvents } from '@annotorious/core';
import { isTouch, type ImageAnnotation } from '@annotorious/core-image';
import { createOpenSeadragonAnnotator, type OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import type { AnnotationLayerProps } from '../annotation-layer-props';
import { useAnnotoriousContext } from '../annotorious';
import { useAnnotatorEvent } from '../hooks/internal/use-annotator-event';
import { useIsomorphicLayoutEffect, useLatest } from '../hooks/internal/use-latest';
import { useLayerProps, type LayerDefaults } from '../hooks/internal/use-layer-props';
import { useAnnotator } from '../hooks/use-annotator';
import { useViewer } from './openseadragon-viewer';

export interface OpenSeadragonAnnotationLayerProps<I extends ImageAnnotation = ImageAnnotation, E = I>
  extends AnnotationLayerProps<I, E> {

  /** 
   * Typical cause: WebGL is unavailable (e.g. hardware acceleration disabled). 
   * Errors are logged to the console if there is no handler.
   */
  onInitError?(error: unknown): void;

  /** Called with all visible annotations, whenever annotations have come into or gone out of view **/
  onViewportIntersect?: LifecycleEvents<E>['viewportIntersect'];

}

const DEFAULTS: LayerDefaults = { drawingEnabled: false, drawingMode: isTouch ? 'drag' : 'click' };

/**
 * Attaches a vanilla OpenSeadragonAnnotator to the enclosing <OpenSeadragonViewer>, 
 * and registers it with the enclosing <Annotorious>. Mounting creates the annotator,
 * unmounting destroys it.
 * 
 * Note: pass stable `style`, `filter` and `userSelectAction` functions (module-level 
 * or memoized). A new function identity re-applies them. For `style` and `filter`, this 
 * triggers a redraw. For `userSelectAction`, it re-publishes the selection, which can 
 * cause an infinite loop if `onSelectionChange` updates state in a parent component.
 */
export const OpenSeadragonAnnotationLayer = <I extends ImageAnnotation = ImageAnnotation, E = I>(
  props: OpenSeadragonAnnotationLayerProps<I, E>
) => {
  const viewer = useViewer();

  const { setAnnotator } = useAnnotoriousContext();

  const annotator = useAnnotator<OpenSeadragonAnnotator<I, E>>();

  const latestProps = useLatest(props);

  // Layout effect, because its cleanup runs before the cleanup of the effect in 
  // <OpenSeadragonViewer>: the annotator must be destroyed before the viewer.
  useIsomorphicLayoutEffect(() => {
    if (!viewer) return;

    let anno: OpenSeadragonAnnotator<I, E>;

    try {
      anno = createOpenSeadragonAnnotator<I, E>(viewer, latestProps.current);
    } catch (error) {
      const { onInitError = console.error } = latestProps.current;
      onInitError(error);
      return;
    }

    setAnnotator(anno);

    return () => {
      anno.destroy();
      setAnnotator(undefined);
    };
  }, [viewer, latestProps, setAnnotator]);

  // Before useLayerProps, which loads the annotations: the annotator 
  // doesn't keep events for listeners that are added later.
  useAnnotatorEvent<E, 'viewportIntersect'>(annotator, 'viewportIntersect', props.onViewportIntersect);

  useLayerProps(annotator, props, DEFAULTS);

  return null;
}
