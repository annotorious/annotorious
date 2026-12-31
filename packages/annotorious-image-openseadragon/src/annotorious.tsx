import { render } from '@solidjs/web';
import OpenSeadragon from 'openseadragon';
import { attachKeyboardEvents } from './events/keyboard-events';
import { attachPointerEvents } from './events/pointer-events';
import { attachViewportEvents } from './events/viewport-events';
import { EditOverlay, createDeckOverlay } from './overlays';
import { fitAnnotationBounds, type FitBoundsOptions } from './utils';
import {
  createAnnotationStateStore,
  createBaseAnnotator,
  createLifecycleObserver,
  createPluginManager,
  createUndoStack,
  UserSelectAction,
  type AnnotationFilter,
  type DrawingStyleExpression,
  type FormatAdapter,
  type History,
  type RuntimeDraftAnnotation,
  type SelectorOf,
  type UserOf
} from '@annotorious/core';
import {
  createEditorRegistry,
  createImageAnnotationStore,
  createToolRegistry,
  DEFAULT_DRAWING_TOOL,
  fillDefaults,
  isImageAnnotation,
  isModalLocked,
  isTouch,
  resolveDrawingMode,
  type AnnotoriousImageOpts,
  type DrawingMode,
  type DrawingTool,
  type ImageAnnotation,
  type ImageAnnotator,
  type RuntimeImageAnnotation,
  type Shape
} from '@annotorious/core-image';
import {
  buildAnnotationIndexes,
  buildAnnotatorSettings,
  buildClientBoundsObserver,
  buildImageRegistry,
  isSourceLessDraft
} from './state';

import '@annotorious/core-image/style.css';
import './annotorious.css';

export interface OpenSeadragonAnnotator<
  I extends ImageAnnotation = ImageAnnotation,
  E = I
> extends ImageAnnotator<I, E> {

  viewer: OpenSeadragon.Viewer;

  fitBounds(arg: { id: string } | string, options?: FitBoundsOptions): void;

  fitBoundsWithConstraints(arg: { id: string } | string, options?: FitBoundsOptions): void;

  /**
   * Tracks the bounding box of an annotation in the browser window (like 
   * `Element.getBoundingClientRect`), e.g. to position a popup next to it.
   */
  observeAnnotationClientBounds(id: string, onChange: (bounds: DOMRect | undefined) => void): () => void;

  registerImage(tiledImage: OpenSeadragon.TiledImage, source: string): void;
  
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
    drawingEnabled: false,
    drawingMode: isTouch ? 'drag' : 'click',
    undoRedoKeys: true,
    userSelectAction: UserSelectAction.EDIT
  });

  const settings = buildAnnotatorSettings({
    draftPromotion: opts.draftPromotion,
    drawingEnabled: opts.drawingEnabled,
    drawingMode: opts.drawingMode,
    modalSelect: opts.modalSelect,
    multiSelect: opts.multiSelect,
    style: opts.style as DrawingStyleExpression<RuntimeImageAnnotation> | undefined
  });

  const plugins = createPluginManager();

  const toolRegistry = createToolRegistry();

  const editorRegistry = createEditorRegistry();

  // The current tool may enforce its own drawing mode
  const getDrawingMode = () => resolveDrawingMode(
    toolRegistry.get(settings.drawing.current.tool),
    settings.drawing.current.mode);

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
    adapter
  );

  const { registry, setOnChange } = buildImageRegistry(viewer, store);
  const imageIndexes = buildAnnotationIndexes(store, registry.resolveSource);
  const clientBounds = buildClientBoundsObserver(viewer, store, registry);
  const deckOverlay = createDeckOverlay(viewer, store, state, registry, imageIndexes, editorRegistry, settings);

  const viewportEvents = attachViewportEvents(viewer, store, state, registry, imageIndexes);

  // Keep source resolution, annotation indexes, Deck rendering and viewport state in sync with image changes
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

    viewportEvents.update();
    clientBounds.refresh();
  });

  registry.startAutoRegistration();

  let isVisible = true;

  const pointerEvents = attachPointerEvents(viewer, store, state, registry, imageIndexes, {
    drawingEnabled: () => isVisible && settings.drawing.current.enabled,
    drawingMode: getDrawingMode,
    // Hidden annotations don't respond to the pointer
    getFilter: () => isVisible ? settings.filter() : () => false,
    modalSelect: settings.modalSelect,
    multiSelect: settings.multiSelect,
    onClickAnnotation: (annotation, event) => lifecycle.emit('clickAnnotation', annotation, event)
  });

  const annotationContainer = document.createElement('div');
  viewer.canvas.appendChild(annotationContainer);

  const disposeEditLayer = render(() => (
    <EditOverlay
      viewer={viewer}
      images={registry}
      store={store}
      state={state}
      settings={settings}
      editorRegistry={editorRegistry}
      toolRegistry={toolRegistry}
      onChangeDraft={deckOverlay.setActiveDraft}
      onClickEditor={pointerEvents.onClick} />
  ), annotationContainer);

  // Disable mouse navigation when dragging should draw a new annotation.
  const updateMouseNavigation = () => viewer.setMouseNavEnabled(
    !(isVisible && settings.drawing.current.enabled && getDrawingMode() === 'drag' && state.selection.isEmpty()));

  const unsubscribeNavigation = state.selection.subscribe(updateMouseNavigation);

  const unsubscribeTools = toolRegistry.subscribe(() => {
    // Don't leave the user without a tool if the current one gets removed
    if (!toolRegistry.get(settings.drawing.current.tool))
      settings.drawing.setTool(DEFAULT_DRAWING_TOOL);

    updateMouseNavigation();
  });

  const isSelectionLocked = () => isModalLocked(state.selection.selected, settings.modalSelect());

  // Show a pointer cursor over annotations, except while drawing, or when a modal 
  // selection blocks clicks. The class goes on `viewer.canvas` because the host app 
  // owns (and may re-render) `viewer.element`.
  const updateHoverClass = () => viewer.canvas.classList.toggle('a9s-hover',
    isVisible && !settings.drawing.current.enabled && !isSelectionLocked() && state.hover.current !== null);

  const unsubscribeHover = state.hover.subscribe(updateHoverClass);

  const unsubscribeHoverSelection = state.selection.subscribe(updateHoverClass);

  const keyboardEvents = attachKeyboardEvents(viewer.element, undoStack, {
    undoRedoKeys: opts.undoRedoKeys,
    // The viewer usually has the focus, not the tool: tools can't handle Escape on their own
    onEscape: () => {
      if (state.selection.isEmpty())
        cancelDrawing();
      else if (!isSelectionLocked())
        state.selection.clear();
    }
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

  const registerDrawingTool: ImageAnnotator['registerDrawingTool'] = (name, component, opts) =>
    toolRegistry.register(name, { component, opts });

  const registerShapeEditor: ImageAnnotator['registerShapeEditor'] = (match, component, opts) =>
    editorRegistry.register(match, { component, opts });

  const setDrawingEnabled = (enabled: boolean) => {
    settings.drawing.setEnabled(enabled);

    if (enabled) {
      state.hover.set(null);
      state.selection.clear();
    }

    updateMouseNavigation();
    updateHoverClass();
  }

  const setDrawingMode = (mode: DrawingMode) => {
    settings.drawing.setMode(mode);
    updateMouseNavigation();
  }

  const setDrawingTool = (name: DrawingTool) => {
    if (!toolRegistry.get(name))
      throw new Error(`No drawing tool named "${name}"`);

    settings.drawing.setTool(name);
    updateMouseNavigation();
  }

  const setFilter = (filter: AnnotationFilter<G, U> | undefined) => {
    settings.setFilter(filter as AnnotationFilter<Shape> | undefined);
    deckOverlay.setFilter();
  }

  const setModalSelect = (enabled: boolean) => {
    settings.setModalSelect(enabled);
    updateHoverClass();
  }

  const setStyle = (style: DrawingStyleExpression<I> | undefined) => {
    settings.setStyle(style as DrawingStyleExpression<RuntimeImageAnnotation> | undefined);
    deckOverlay.setStyle();
  }

  const setUser = (user: U) => {
    settings.setUser(user);
  }

  const setVisible = (visible: boolean) => {
    isVisible = visible;
    updateMouseNavigation();
    updateHoverClass();
    deckOverlay.setVisible(visible);
    annotationContainer.style.display = visible ? '' : 'none';
  }

  const destroy = () => {
    // Plugins first, while everything they depend on still works
    plugins.destroy();
    unsubscribeTools();

    pointerEvents.destroy();
    viewportEvents.destroy();
    clientBounds.destroy();
    keyboardEvents.destroy();

    disposeEditLayer();

    annotationContainer.remove();
    deckOverlay.destroy();

    imageIndexes.destroy();
    registry.destroy();
    lifecycle.destroy();
    undoStack.destroy();

    unsubscribeNavigation();
    unsubscribeHover();
    unsubscribeHoverSelection();

    viewer.setMouseNavEnabled(true);
    
    state.destroy();
  }

  const anno = {
    ...base,
    element: viewer.element,
    addPlugin: (plugin, ...opts) => plugins.add(anno, plugin, ...opts),
    cancelDrawing,
    destroy,
    fitBounds,
    fitBoundsWithConstraints,
    getDrawingTool: () => settings.drawing.current.tool,
    getUser: () => settings.user() as U,
    isDrawingEnabled: () => settings.drawing.current.enabled,
    listDrawingTools: toolRegistry.keys,
    observeAnnotationClientBounds: clientBounds.observe,
    off: lifecycle.off,
    on: lifecycle.on,
    registerDrawingTool,
    registerImage: registry.register,
    registerShapeEditor,
    setDrawingEnabled,
    setDrawingMode,
    setDrawingTool,
    setFilter,
    setModalSelect,
    setStyle,
    setUser,
    setVisible,
    unregisterImage: registry.unregister,
    state,
    store,
    viewer
  } as OpenSeadragonAnnotator<I, E>;

  return anno;
}
