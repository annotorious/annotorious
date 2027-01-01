import { useEffect } from 'react';
import { createAnonymousGuest, UserSelectAction, type DrawingStyleExpression } from '@annotorious/core';
import type { DrawingMode, ImageAnnotation, ImageAnnotator, RuntimeImageAnnotation } from '@annotorious/core-image';
import { useAnnotatorEvents } from './use-annotator-event';
import { useSyncAnnotations } from './use-sync-annotations';
import type { AnnotationLayerProps } from '../../annotation-layer-props';

/** Defaults that differ between annotators. Must match those of the vanilla annotator. **/
export interface LayerDefaults {

  drawingEnabled: boolean;

  drawingMode: DrawingMode;

}

/** Applies the props of an annotation layer to its annotator, and keeps them in sync **/
export const useLayerProps = <I extends ImageAnnotation, E>(
  annotator: ImageAnnotator<I, E> | undefined, 
  props: AnnotationLayerProps<I, E>,
  defaults: LayerDefaults
) => {
  useSyncAnnotations(annotator, props);

  useAnnotatorEvents(annotator, props);

  const { filter, modalSelect, style, tool, user, userSelectAction, visible } = props;

  const drawingEnabled = props.drawingEnabled ?? defaults.drawingEnabled;

  const drawingMode = props.drawingMode ?? defaults.drawingMode;

  useEffect(() => {
    annotator?.setDrawingEnabled(drawingEnabled);
  }, [annotator, drawingEnabled]);

  useEffect(() => {
    annotator?.setDrawingMode(drawingMode);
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
    // No user (e.g. after logout): don't attribute changes to the previous user
    annotator?.setUser(user ?? createAnonymousGuest());
  }, [annotator, user]);

  useEffect(() => {
    annotator?.setUserSelectAction(userSelectAction ?? UserSelectAction.EDIT);
  }, [annotator, userSelectAction]);

  useEffect(() => {
    annotator?.setVisible(visible ?? true);
  }, [annotator, visible]);
}
