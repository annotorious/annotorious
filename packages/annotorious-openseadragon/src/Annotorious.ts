import type OpenSeadragon from 'openseadragon';
import type { SvelteComponent } from 'svelte';
import { 
  createAnonymousGuest, 
  createBaseAnnotator, 
  createLifecycleObserver,
  createUndoStack, 
  UserSelectAction
} from '@annotorious/core';
import type { 
  Annotation,
  Annotator, 
  DrawingStyleExpression, 
  Filter, 
  PresenceProvider, 
  User 
} from '@annotorious/core';
import { 
  createImageAnnotatorState, 
  fillDefaults, 
  getTool,
  initKeyboardCommands,
  isTouch,
  listDrawingTools,
  registerTool,
  registerEditor
} from '@annotorious/annotorious';
import type {
  DrawingTool, 
  DrawingToolOpts, 
  ImageAnnotation,
  ShapeType, 
  Theme,
  DrawingMode,
} from '@annotorious/annotorious';
import type { PixiLayerClickEvent } from './annotation';
import { PixiLayer, SVGDrawingLayer, SVGPresenceLayer, SVGSelectionLayer } from './annotation';
import type { AnnotoriousOSDOpts } from './AnnotoriousOSDOpts';
import { setTheme as _setTheme } from './themes';
import { updateSelection } from './utils';
import { 
  fitBounds as _fitBounds, 
  fitBoundsWithConstraints as _fitBoundsWithConstraints, 
  type FitboundsOptions 
} from './api';

import '@annotorious/annotorious/annotorious.css';

export interface OpenSeadragonAnnotator<I extends Annotation = ImageAnnotation, E extends unknown = ImageAnnotation> extends Annotator<I, E> {

  viewer: OpenSeadragon.Viewer;

  cancelDrawing(): void;

  getDrawingTool(): string | undefined;

  isDrawingEnabled(): boolean;

  fitBounds(arg: { id: string } | string, opts?: FitboundsOptions): void;

  fitBoundsWithConstraints(arg: { id: string } | string, opts?: FitboundsOptions): void;

  listDrawingTools(): string[];

  registerDrawingTool(name: string, tool: typeof SvelteComponent, opts?: DrawingToolOpts): void;

  registerShapeEditor(shapeType: ShapeType, editor: typeof SvelteComponent): void;

  setDrawingTool(name: DrawingTool): void;

  setDrawingEnabled(enabled: boolean): void;

  setDrawingMode(mode: DrawingMode): void;

  setModalSelect(modalSelect: boolean): void;

  setTheme(theme: 'light' | 'dark' | 'auto'): void;

}

export const createOSDAnnotator = <I extends Annotation = ImageAnnotation, E extends unknown = ImageAnnotation>(
  viewer: OpenSeadragon.Viewer, 
  options: AnnotoriousOSDOpts<I, E> = {}
): OpenSeadragonAnnotator<I, E> => {

  const opts = fillDefaults<I, E>(options, {
    drawingEnabled: false,
    drawingMode: isTouch ? 'drag' : 'click',
    userSelectAction: UserSelectAction.EDIT,
    theme: 'light'
  }) as AnnotoriousOSDOpts<I, E>;

  const state = createImageAnnotatorState<I, E>(opts);

  const { hover, selection, store } = state;

  const undoStack = createUndoStack(store, opts.initialHistory);

  const lifecycle = createLifecycleObserver<I, E>(
    state, undoStack, opts.adapter, opts.autoSave);

  let currentUser: User = createAnonymousGuest();

  let drawingEnabled = opts.drawingEnabled;

  let drawingMode = opts.drawingMode;

  let modalSelect = opts.modalSelect;

  const keyboardCommands = opts.disableUndoRedoKeys ? undefined : initKeyboardCommands(undoStack, viewer.element);

  const displayLayer = new PixiLayer({
    target: viewer.element,
    props: { 
      state, 
      viewer, 
      style: opts.style,
      filter: undefined,
      polygonSimplificationTolerance: opts.polygonSimplificationTolerance
    }
  });

  const presenceLayer = new SVGPresenceLayer({
    target: viewer.element.querySelector('.openseadragon-canvas')!,
    props: { 
      provider: undefined,
      store,
      viewer
    }
  });

  const drawingLayer = new SVGDrawingLayer({
    target: viewer.element.querySelector('.openseadragon-canvas')!,
    props: { 
      disableRectangleRotation: opts.disableRectangleRotation,
      drawingEnabled: Boolean(drawingEnabled),
      filter: undefined,
      multiSelect: opts.multiSelect,
      preferredDrawingMode: drawingMode!,
      state,
      style: opts.style,
      user: currentUser, 
      viewer
    }
  });

  const selectionLayer = options.multiSelect ? new SVGSelectionLayer({
    target: viewer.element.querySelector('.openseadragon-canvas')!,
    props: {
      state,
      viewer
    }
  }) : undefined;

  displayLayer.$on('click', (evt: CustomEvent<PixiLayerClickEvent<I>>) => {    
    const { originalEvent, annotation } = evt.detail;

    // Shorthand
    const getNextSelection = (annotation: I) =>
      updateSelection(annotation.id, originalEvent, selection, opts.multiSelect);

    if (modalSelect) {
      // Ignore click event if there is a selection
      if (selection.isEmpty() && annotation)
        selection.userSelect(getNextSelection(annotation), originalEvent);
    } else {
      // Ignore click event if drawing is currently active with mode 'click'
      const blockEvent = (drawingMode === 'click' && drawingEnabled);

      if (annotation && !blockEvent) {
        selection.userSelect(getNextSelection(annotation), originalEvent);
      } else if (!selection.isEmpty()) {
        // Click on empty space while there is currently a selection
        if (opts.multiSelect) {
          // Only clear selection if no modifier key pressed
          const hasModifier = originalEvent.metaKey || originalEvent.shiftKey || originalEvent.ctrlKey;
          if (!hasModifier) 
            selection.userSelect([], originalEvent);
        } else {
          // Always clear selection
          selection.userSelect([], originalEvent);
        }
      }
    }
  });

  (viewer.element as HTMLElement).addEventListener('pointerdown', (event: PointerEvent) => {
    if (hover.current) {
      const hovered = store.getAnnotation(hover.current)!;
      lifecycle.emit('clickAnnotation', hovered, event);
    }
  });
  
  _setTheme(viewer, opts.theme!);

  /*************************/
  /*      External API     */
  /******++++++*************/

  // Most of the external API functions are covered in the base annotator
  const base = createBaseAnnotator<I, E>(state, undoStack, opts.adapter);

  const cancelDrawing = () =>
    drawingLayer.cancelDrawing();

  const destroy = () => {
    // Destroy Svelte layers
    displayLayer.$destroy();
    presenceLayer.$destroy();
    drawingLayer.$destroy();
    selectionLayer?.$destroy();

    // Other cleanup actions
    keyboardCommands?.destroy();
    undoStack.destroy();
  }

  const fitBounds = _fitBounds(viewer, store);

  const fitBoundsWithConstraints = _fitBoundsWithConstraints(viewer, store);

  const getDrawingTool = () =>
    drawingLayer.getDrawingTool();

  const getUser = () => currentUser;

  const isDrawingEnabled = () => 
    drawingLayer.isDrawingEnabled();

  const registerDrawingTool = (name: string, tool: typeof SvelteComponent, opts?: DrawingToolOpts) =>
    registerTool(name, tool, opts);

  const registerShapeEditor = (shapeType: ShapeType, editor: typeof SvelteComponent) =>
    registerEditor(shapeType, editor);

  const setDrawingTool = (name: DrawingTool) => {
    // Validate that the tool exists
    const toolSpec = getTool(name);
    if (!toolSpec)
      throw `No drawing tool named ${name}`;
    
    // @ts-ignore
    drawingLayer.$set({ toolName: name });
  }

  const setDrawingEnabled = (enabled: boolean) => {
    drawingEnabled = enabled;
    drawingLayer.$set({ drawingEnabled: enabled });
  }

  const setDrawingMode = (mode: DrawingMode) => {
    // Just being a bit defensive on the outside API
    drawingMode = mode || (isTouch ? 'drag' : 'click');
    drawingLayer.$set({ preferredDrawingMode: drawingMode });
  }

  const setFilter = (filter: Filter<I> | undefined) => {
    // @ts-ignore
    displayLayer.$set({ filter });
    // @ts-ignore
    drawingLayer.$set({ filter });
  }

  const setModalSelect = (enabled: boolean) =>
    modalSelect = enabled;

  const setStyle = (style: DrawingStyleExpression<I> | undefined) => {
    displayLayer.$set({ style: style as DrawingStyleExpression<ImageAnnotation> });
    drawingLayer.$set({ style: style as DrawingStyleExpression<ImageAnnotation> });
  }

  const setPresenceProvider = (provider: PresenceProvider) =>
    // @ts-ignore
    presenceLayer.$set({ provider });

  const setTheme = (theme: Theme) => _setTheme(viewer, theme);

  const setUser = (user: User) => {
    currentUser = user;
    drawingLayer.$set({ user });
  }

  const setVisible = (visible: boolean) =>
    // @ts-ignore
    displayLayer.$set({ visible });

  return {
    ...base,
    cancelDrawing,
    destroy,
    fitBounds,
    fitBoundsWithConstraints,
    getDrawingTool,
    getUser,
    isDrawingEnabled,
    listDrawingTools,
    on: lifecycle.on,
    off: lifecycle.off,
    registerDrawingTool,
    registerShapeEditor,
    setDrawingEnabled,
    setDrawingMode,
    setDrawingTool,
    setFilter,
    setModalSelect,
    setPresenceProvider,
    setStyle,
    setTheme,
    setUser,
    setVisible,
    state,
    viewer
  }

}
