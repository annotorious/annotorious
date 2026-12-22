import { useEffect, useRef, useState } from 'react';
import type { User } from '@annotorious/core';
import type { AnnotoriousImageOpts, DrawingTool, ImageAnnotation } from '@annotorious/core-image';
import { 
  createOpenSeadragonAnnotator, 
  type OpenSeadragonAnnotator 
} from '@annotorious/openseadragon';
import { useRegisterAnnotator } from '../annotorious-provider';
import { useViewer } from './openseadragon-viewer';

export type OpenSeadragonAnnotatorLayerProps<I extends ImageAnnotation = ImageAnnotation, E = I> = 
  AnnotoriousImageOpts<I, E> & {

  tool?: DrawingTool;

  user?: User;

  /** Annotations are visible by default */
  visible?: boolean;

  /** Typical cause: hardware acceleration (WebGL) is unavailable */
  onInitError?(error: unknown): void;

}

/**
 * Attaches a vanilla OpenSeadragonAnnotator to the enclosing <OpenSeadragonViewer>,
 * and registers it with the nearest <AnnotoriousProvider>. Mounting this component
 * creates the annotator, unmounting it destroys it. Renders no DOM of its own.
 */
export const OpenSeadragonAnnotatorLayer = <I extends ImageAnnotation = ImageAnnotation, E = I>(
  props: OpenSeadragonAnnotatorLayerProps<I, E>
) => {
  const { tool, user, visible, onInitError, ...opts } = props;

  const viewer = useViewer();

  const [annotator, setAnnotator] = useState<OpenSeadragonAnnotator<I, E>>();

  // Init options are applied once, on creation. Changes to updateable 
  // options are synced via the effects below.
  const initialOpts = useRef(opts);
  const onInitErrorRef = useRef(onInitError);

  useEffect(() => {
    if (!viewer) return;

    let anno: OpenSeadragonAnnotator<I, E>;

    try {
      anno = createOpenSeadragonAnnotator<I, E>(viewer, initialOpts.current);
    } catch (error) {
      onInitErrorRef.current?.(error);
      return;
    }

    setAnnotator(anno);

    return () => {
      anno.destroy();
      setAnnotator(undefined);
    };
  }, [viewer]);

  useRegisterAnnotator(annotator);

  // Sync updateable props
  useEffect(() => {
    if (annotator && props.drawingEnabled !== undefined) 
      annotator.setDrawingEnabled(props.drawingEnabled);
  }, [annotator, props.drawingEnabled]);

  useEffect(() => {
    if (annotator && tool) annotator.setDrawingTool(tool);
  }, [annotator, tool]);

  useEffect(() => {
    if (annotator && user) annotator.setUser(user);
  }, [annotator, user]);

  useEffect(() => {
    annotator?.setVisible(visible ?? true);
  }, [annotator, visible]);

  // TODO: drawingMode, filter, style, userSelectAction, modalSelect, ...

  return null;
}
