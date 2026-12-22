import { render } from '@solidjs/web';
import OpenSeadragon from 'openseadragon';
import { attachKeyboardCommands } from './keyboard-commands';
import { attachPointerEvents } from './pointer-events';
import { EditOverlay, createDeckOverlay } from './overlays';
import { fitAnnotationBounds, type FitBoundsOptions } from './utils';
import {
  createAnnotationStateStore,
  createBaseAnnotator,
  createLifecycleObserver,
  createUndoStack,
  UserSelectAction,
  type AnnotationFilter,
  type Annotator,
  type DrawingStyleExpression,
  type FormatAdapter,
  type History,
  type RuntimeDraftAnnotation,
  type SelectorOf,
  type UserOf
} from '@annotorious/core';
import {
  createImageAnnotationStore,
  fillDefaults,
  getTool,
  isImageAnnotation,
  listDrawingTools,
  type AnnotoriousImageOpts,
  type DrawingMode,
  type DrawingTool,
  type ImageAnnotation,
  type RuntimeImageAnnotation,
  type Shape,
  type Snapper
} from '@annotorious/core-image';
import {
  buildAnnotationIndexes,
  buildAnnotatorSettings,
  buildImageRegistry,
  isSourceLessDraft,
  type ImageRegistry
} from './state';

import '@annotorious/core-image/style.css';
import './annotorious.css';

export interface OpenSeadragonAnnotator<
  I extends ImageAnnotation = ImageAnnotation,
  E = I
> extends Annotator<RuntimeImageAnnotation, E> {

  element: HTMLElement;

  viewer: OpenSeadragon.Viewer;

  cancelDrawing(): void;

  fitBounds(arg: { id: string } | string, options?: FitBoundsOptions): void;

  fitBoundsWithConstraints(arg: { id: string } | string, options?: FitBoundsOptions): void;

  getDrawingTool(): string;

  isDrawingEnabled(): boolean;

  listDrawingTools(): string[];

  registerImage(tiledImage: OpenSeadragon.TiledImage, source: string): void;
  
  setDrawingEnabled(enabled: boolean): void;

  setDrawingMode(mode: DrawingMode): void;

  setDrawingTool(name: DrawingTool): void;

  /** 
   * Sets the snapper used while drawing and editing, or turns snapping
   * off if undefined. Combine snappers with `composeSnappers`.
   */
  setSnapper(snapper: Snapper | undefined): void;
  
  unregisterImage(source: string): void;

}

export const createOpenSeadragonAnnotator = <
  I extends ImageAnnotation = ImageAnnotation,
  E = I
>(
  viewer: OpenSeadragon.Viewer,
  options: AnnotoriousImageOpts<I, E> = {}
): OpenSeadragonAnnotator<I, E> => {
  if (!viewer)
    throw new Error('Missing OpenSeadragon viewer');

  type G = SelectorOf<I>;
  type U = UserOf<I>;

  const opts = fillDefaults<I, E>(options, {
    draftPromotion: 'auto',
    drawingEnabled: true,
    drawingMode: 'drag',
    undoRedoKeys: true,
    userSelectAction: UserSelectAction.EDIT
  });

  const settings = buildAnnotatorSettings({
    draftPromotion: opts.draftPromotion,
    drawingEnabled: opts.drawingEnabled,
    drawingMode: opts.drawingMode,
    multiSelect: opts.multiSelect,
    snapper: opts.snapper,
    style: opts.style as DrawingStyleExpression<RuntimeImageAnnotation> | undefined
  });

  const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
  const adapter = opts.adapter as FormatAdapter<RuntimeImageAnnotation, E> | undefined;
  const state = createAnnotationStateStore<RuntimeImageAnnotation, E>(store, {
    defaultSelectionAction: opts.userSelectAction,
    adapter
  });

  const undoStack = createUndoStack(store, opts.initialHistory as History<RuntimeImageAnnotation> | undefined);
  
  const lifecycle = createLifecycleObserver<RuntimeImageAnnotation, E>(
    store,
    state,
    undoStack,
    undefined,
    adapter
  );

  const { registry, setOnChange } = buildImageRegistry(viewer, store);
  const imageIndexes = buildAnnotationIndexes(store, registry.resolveSource);
  const deckOverlay = createDeckOverlay(viewer, store, state, registry, imageIndexes, settings);

  // Keep source resolution, annotation indexes and Deck rendering in sync with image changes
  setOnChange((reason, source) => {
    if (reason === 'registered') {
      imageIndexes.rebuild(source);
      deckOverlay.onImageChanged(source);
    } else if (reason === 'removed') {
      deckOverlay.onImageRemoved(source);
      registry.all().forEach(image => imageIndexes.rebuild(image.source));
      deckOverlay.refresh();
    } else if (reason === 'order') {
      // Note that 'order' also fires when images are added and removed! 
      // Image changes can affect source-less annotation bindings: resolve 
      // default source, then rebuild indexes and rendering 
      if (store.getAnnotations().some(annotation => annotation.target.source === undefined) ||
        store.getDrafts().some(isSourceLessDraft))
        registry.resolveSource(undefined);

      registry.all().forEach(image => imageIndexes.rebuild(image.source));

      deckOverlay.refresh();
    } else {
      deckOverlay.refreshTransforms();
    }
  });

  registry.startAutoRegistration();

  const annotationContainer = document.createElement('div');
  viewer.canvas.appendChild(annotationContainer);

  const disposeEditLayer = render(() => (
    <EditOverlay
      viewer={viewer}
      images={registry}
      indexes={imageIndexes}
      store={store}
      state={state}
      settings={settings} />
  ), annotationContainer);

  // Disable mouse navigation when dragging should draw a new annotation.
  const updateMouseNavigation = () => viewer.setMouseNavEnabled(
    !(settings.drawing.current.enabled && settings.drawing.current.mode === 'drag' && state.selection.isEmpty()));

  const unsubscribeNavigation = state.selection.subscribe(updateMouseNavigation);

  const keyboardCommands = attachKeyboardCommands(viewer.element, state.selection, undoStack, opts.undoRedoKeys);

  const pointerEvents = attachPointerEvents(viewer, store, state, registry, imageIndexes, {
    drawingEnabled: () => settings.drawing.current.enabled,
    drawingMode: () => settings.drawing.current.mode,
    drawingTool: () => settings.drawing.current.tool,
    getFilter: settings.filter,
    multiSelect: settings.multiSelect,
    onClickAnnotation: (annotation, event) => lifecycle.emit('clickAnnotation', annotation, event)
  });

  const base = createBaseAnnotator<RuntimeImageAnnotation, E>(
    store,
    state.selection,
    undoStack,
    adapter as FormatAdapter<RuntimeImageAnnotation, E>
  );

  /*************************/
  /*      External API     */
  /******++++++*************/

  const cancelDrawing = () => {
    settings.drawing.cancel();
    updateMouseNavigation();
  }

  const fitBounds = (arg: { id: string } | string, options?: FitBoundsOptions, constrained = false) => {
    const id = typeof arg === 'string' ? arg : arg.id;

    const annotation = store.getAnnotation(id);
    if (!annotation)
      throw new Error(`Cannot fit annotation ${id} - does not exist`);

    if (!isImageAnnotation(annotation))
      throw new Error(`Cannot fit annotation ${id} - target has no image bounds`);

    const source = registry.resolveSource(annotation.target.source);
    const image = source === null ? undefined : registry.get(source);
    if (!image)
      throw new Error(`Cannot fit annotation ${id} - image is not registered or source is ambiguous`);

    fitAnnotationBounds(viewer, image, annotation.target.selector.geometry.bounds, options, constrained);
  }

  const fitBoundsWithConstraints = (arg: { id: string } | string, options?: FitBoundsOptions) =>
    fitBounds(arg, options, true);

  const setDrawingEnabled = (enabled: boolean) => {
    settings.drawing.setEnabled(enabled);
    if (enabled) {
      state.hover.set(null);
      state.selection.clear();
    }
    updateMouseNavigation();
  }

  const setDrawingMode = (mode: DrawingMode) => {
    settings.drawing.setMode(mode);
    updateMouseNavigation();
  }

  const setDrawingTool = (name: DrawingTool) => {
    if (!getTool(name))
      throw new Error(`No drawing tool named "${name}"`);
    settings.drawing.setTool(name);
  }

  const setFilter = (filter: AnnotationFilter<G, U> | undefined) => {
    settings.setFilter(filter as AnnotationFilter<Shape> | undefined);
    deckOverlay.setFilter();
  }

  const setStyle = (style: DrawingStyleExpression<I> | undefined) => {
    settings.setStyle(style as DrawingStyleExpression<RuntimeImageAnnotation> | undefined);
    deckOverlay.setStyle();
  }

  const setUser = (user: U) => {
    settings.setUser(user);
  }

  const setVisible = (visible: boolean) => {
    deckOverlay.setVisible(visible);
    annotationContainer.style.display = visible ? '' : 'none';
  }

  const destroy = () => {
    pointerEvents.destroy();
    keyboardCommands.destroy();
    disposeEditLayer();
    annotationContainer.remove();
    deckOverlay.destroy();
    imageIndexes.destroy();
    registry.destroy();
    lifecycle.destroy();
    undoStack.destroy();
    unsubscribeNavigation();
    viewer.setMouseNavEnabled(true);
    state.destroy();
  }

  return {
    ...base,
    element: viewer.element,
    cancelDrawing,
    destroy,
    fitBounds,
    fitBoundsWithConstraints,
    getDrawingTool: () => settings.drawing.current.tool,
    getUser: () => settings.user() as U,
    isDrawingEnabled: () => settings.drawing.current.enabled,
    listDrawingTools,
    off: lifecycle.off,
    on: lifecycle.on,
    registerImage: registry.register,
    setDrawingEnabled,
    setDrawingMode,
    setDrawingTool,
    setFilter,
    setSnapper: settings.setSnapper,
    setStyle,
    setUser,
    setVisible,
    unregisterImage: registry.unregister,
    state,
    store,
    viewer
  } as OpenSeadragonAnnotator<I, E>;
}
