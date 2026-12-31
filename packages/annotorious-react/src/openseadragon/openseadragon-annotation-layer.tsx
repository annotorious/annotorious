import { useEffect } from 'react';
import { 
  UserSelectAction, 
  type AnnotationFilter, 
  type DrawingStyleExpression, 
  type User 
} from '@annotorious/core';
import { 
  isTouch, 
  type AnnotoriousImageOpts, 
  type DrawingTool, 
  type ImageAnnotation, 
  type RuntimeImageAnnotation, 
  type Shape 
} from '@annotorious/core-image';
import { createOpenSeadragonAnnotator, type OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { useSyncAnnotations } from '../hooks/internal/use-sync-annotations';
import { useAnnotatorEvents } from '../hooks/internal/use-annotator-event';
import { useIsomorphicLayoutEffect, useLatest } from '../hooks/internal/use-latest';
import { useAnnotator } from '../hooks/use-annotator';
import type { AnnotationDataProps, AnnotatorEventProps } from '../annotation-layer-props';
import { useAnnotoriousContext } from '../annotorious';
import { useViewer } from './openseadragon-viewer';

export interface OpenSeadragonAnnotationLayerProps<I extends ImageAnnotation = ImageAnnotation, E = I>
  extends AnnotoriousImageOpts<I, E>, AnnotationDataProps<E>, AnnotatorEventProps<E> {

  filter?: AnnotationFilter<Shape>;

  tool?: DrawingTool;

  user?: User;

  /** @default true **/
  visible?: boolean;

  /** 
   * Typical cause: WebGL is unavailable (e.g. hardware acceleration disabled). 
   * Errors are logged to the console if there is no handler.
   */
  onInitError?(error: unknown): void;

}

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

  useSyncAnnotations(annotator, props);

  useAnnotatorEvents(annotator, props);

  const { drawingEnabled, drawingMode, filter, modalSelect, style, tool, user, userSelectAction, visible } = props;

  useEffect(() => {
    annotator?.setDrawingEnabled(drawingEnabled ?? false);
  }, [annotator, drawingEnabled]);

  useEffect(() => {
    annotator?.setDrawingMode(drawingMode ?? (isTouch ? 'drag' : 'click'));
  }, [annotator, drawingMode]);

  useEffect(() => {
    annotator?.setFilter(filter);
  }, [annotator, filter]);

  useEffect(() => {
    annotator?.setModalSelect(modalSelect ?? false);
  }, [annotator, modalSelect]);

  useEffect(() => {
    annotator?.setStyle(style as DrawingStyleExpression<RuntimeImageAnnotation> | undefined);
  }, [annotator, style]);

  useEffect(() => {
    annotator?.setDrawingTool(tool ?? 'rectangle');
  }, [annotator, tool]);

  useEffect(() => {
    if (annotator && user) annotator.setUser(user);
  }, [annotator, user]);

  useEffect(() => {
    annotator?.setUserSelectAction(userSelectAction ?? UserSelectAction.EDIT);
  }, [annotator, userSelectAction]);

  useEffect(() => {
    annotator?.setVisible(visible ?? true);
  }, [annotator, visible]);

  return null;
}
