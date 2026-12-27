import { useEffect, useRef } from 'react';
import type { User } from '@annotorious/core';
import type { AnnotoriousImageOpts, DrawingTool, ImageAnnotation } from '@annotorious/core-image';
import { 
  createOpenSeadragonAnnotator, 
  type OpenSeadragonAnnotator 
} from '@annotorious/openseadragon';
import { useAnnotoriousContext } from '../annotorious';
import { useAnnotationData } from '../hooks/internal/use-annotation-data';
import { useAnnotatorEvents } from '../hooks/internal/use-annotator-events';
import type { AnnotationDataProps, AnnotatorEventProps } from '../annotation-layer-props';
import { useCreateOnlyProps } from '../hooks/internal/use-create-only-props';
import { useLatest } from '../hooks/internal/use-latest';
import { useAnnotator } from '../hooks/use-annotator';
import { useViewer } from './openseadragon-viewer';

const COMPONENT = 'OpenSeadragonAnnotationLayer';

const IMAGE_OPTS_KEYS = [
  'adapter',
  'draftPromotion',
  'drawingEnabled',
  'drawingMode',
  'initialHistory',
  'modalSelect',
  'multiSelect',
  'style',
  'undoRedoKeys',
  'userSelectAction'
] as const satisfies readonly (keyof AnnotoriousImageOpts)[];

type Filter<I extends ImageAnnotation, E> = Parameters<OpenSeadragonAnnotator<I, E>['setFilter']>[0];

type Style<I extends ImageAnnotation, E> = Parameters<OpenSeadragonAnnotator<I, E>['setStyle']>[0];

export type OpenSeadragonAnnotationLayerProps<I extends ImageAnnotation = ImageAnnotation, E = I> = 
  AnnotoriousImageOpts<I, E> & 
  AnnotationDataProps<E> & 
  AnnotatorEventProps<E> & {

  filter?: Filter<I, E>;

  tool?: DrawingTool;

  user?: User;

  /** Annotations are visible by default. */
  visible?: boolean;

  /** Typical cause: WebGL is unavailable (e.g. hardware acceleration disabled). */
  onInitError?(error: unknown): void;

}

const pickDefined = <T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Partial<Pick<T, K>> =>
  keys.reduce((picked, key) => 
    obj[key] === undefined ? picked : { ...picked, [key]: obj[key] }, {} as Partial<Pick<T, K>>);

/**
 * Attaches a vanilla OpenSeadragonAnnotator to the enclosing <OpenSeadragonViewer>, 
 * and registers it with the enclosing <Annotorious>. Mounting creates the annotator,
 * unmounting destroys it. Renders no DOM of its own.
 * 
 * Props `adapter`, `draftPromotion`, `initialHistory`, `modalSelect`, `multiSelect` 
 * and `undoRedoKeys` apply on mount only. All other props update the annotator live.
 * 
 * Note: pass stable `style` and `filter` functions (module-level or memoized). 
 * A new function identity re-applies them, which triggers a redraw.
 */
export const OpenSeadragonAnnotationLayer = <I extends ImageAnnotation = ImageAnnotation, E = I>(
  props: OpenSeadragonAnnotationLayerProps<I, E>
) => {
  const viewer = useViewer();

  const { setAnnotator } = useAnnotoriousContext();

  const annotator = useAnnotator<OpenSeadragonAnnotator<I, E>>();

  // `adapter` is excluded from the warning: it's often created inline
  useCreateOnlyProps(COMPONENT, {
    draftPromotion: props.draftPromotion,
    initialHistory: props.initialHistory,
    modalSelect: props.modalSelect,
    multiSelect: props.multiSelect,
    undoRedoKeys: props.undoRedoKeys
  });

  const initialOpts = useRef(pickDefined(props, IMAGE_OPTS_KEYS) as AnnotoriousImageOpts<I, E>);

  const onInitError = useLatest(props.onInitError);

  useEffect(() => {
    if (!viewer) return;

    let anno: OpenSeadragonAnnotator<I, E>;

    try {
      anno = createOpenSeadragonAnnotator<I, E>(viewer, initialOpts.current);
    } catch (error) {
      onInitError.current?.(error);
      return;
    }

    setAnnotator(anno);

    return () => {
      anno.destroy();
      setAnnotator(undefined);
    };
  }, [viewer, onInitError, setAnnotator]);

  useAnnotationData(annotator, props);

  useAnnotatorEvents(annotator, props);

  // Live props
  const { drawingEnabled, drawingMode, filter, style, tool, user, userSelectAction, visible } = props;

  useEffect(() => {
    if (annotator && drawingEnabled !== undefined) annotator.setDrawingEnabled(drawingEnabled);
  }, [annotator, drawingEnabled]);

  useEffect(() => {
    if (annotator && drawingMode) annotator.setDrawingMode(drawingMode);
  }, [annotator, drawingMode]);

  useEffect(() => {
    annotator?.setFilter(filter);
  }, [annotator, filter]);

  useEffect(() => {
    annotator?.setStyle(style as Style<I, E>);
  }, [annotator, style]);

  useEffect(() => {
    if (annotator && tool) annotator.setDrawingTool(tool);
  }, [annotator, tool]);

  useEffect(() => {
    if (annotator && user) annotator.setUser(user);
  }, [annotator, user]);

  useEffect(() => {
    if (annotator && userSelectAction) annotator.setUserSelectAction(userSelectAction);
  }, [annotator, userSelectAction]);

  useEffect(() => {
    annotator?.setVisible(visible ?? true);
  }, [annotator, visible]);

  return null;
}
