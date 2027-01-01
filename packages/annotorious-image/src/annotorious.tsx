import { render } from '@solidjs/web';
import { attachKeyboardCommands } from './events/keyboard-events';
import { AnnotationOverlay } from './overlay';
import { buildAnnotatorSettings, buildClientBoundsObserver } from './state';
import { resolveImage, wrapImage, type AnnotatableImage } from './utils';
import {
  createAnnotationStateStore,
  createBaseAnnotator,
  createLifecycleObserver,
  createPluginManager,
  createUndoStack,
  UserSelectAction,
  type Annotation,
  type AnnotationFilter,
  type DrawingStyleExpression,
  type FormatAdapter,
  type RuntimeAnnotation,
  type RuntimeDraftAnnotation,
  type User
} from '@annotorious/core';
import {
  createEditorRegistry,
  createImageAnnotationStore,
  createToolRegistry,
  DEFAULT_DRAWING_TOOL,
  fillDefaults,
  isModalLocked,
  type AnnotoriousImageOpts,
  type DrawingMode,
  type DrawingTool,
  type ImageAnnotation,
  type ImageAnnotator
} from '@annotorious/core-image';

import '@annotorious/core-image/style.css';
import './annotorious.css';

export const createImageAnnotator = <
  I extends Annotation = ImageAnnotation,
  E = I
>(
  image: string | AnnotatableImage,
  options: AnnotoriousImageOpts<I, E> = {}
): ImageAnnotator<I, E> => {
  const img = resolveImage(image);

  // Internally, annotators work with any type of annotation: `I` only matters to the host app
  const opts = fillDefaults(options as unknown as AnnotoriousImageOpts<RuntimeAnnotation, E>, {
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
    modalSelect: opts.modalSelect,
    multiSelect: opts.multiSelect,
    style: opts.style
  });

  const plugins = createPluginManager();

  const toolRegistry = createToolRegistry();

  const editorRegistry = createEditorRegistry();

  // Don't leave the user without a tool if the current one gets removed
  const unsubscribeTools = toolRegistry.subscribe(() => {
    if (!toolRegistry.get(settings.drawing.current.tool))
      settings.drawing.setTool(DEFAULT_DRAWING_TOOL);
  });

  const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();

  const adapter = opts.adapter;

  const state = createAnnotationStateStore<RuntimeAnnotation, E>(store, {
    defaultSelectionAction: opts.userSelectAction,
    adapter
  });

  const undoStack = createUndoStack(store, opts.initialHistory);

  const lifecycle = createLifecycleObserver<RuntimeAnnotation, E>(
    store,
    state,
    undoStack,
    adapter
  );

  const { container, unwrap } = wrapImage(img);

  const clientBounds = buildClientBoundsObserver(img, store);

  // The layer gets its own parent element, because disposing the Solid root clears it.
  // The host app may have added elements to the container (e.g. popups), which must stay intact.
  const layerContainer = document.createElement('div');
  container.appendChild(layerContainer);

  const disposeLayer = render(() => (
    <AnnotationOverlay
      container={container}
      image={img}
      store={store}
      state={state}
      settings={settings}
      editorRegistry={editorRegistry}
      toolRegistry={toolRegistry}
      onClickAnnotation={(annotation, event) => lifecycle.emit('clickAnnotation', annotation, event)} />
  ), layerContainer);

  const keyboardCommands = attachKeyboardCommands(container, undoStack, {
    undoRedoKeys: opts.undoRedoKeys,
    onEscape: () => {
      if (!state.selection.isEmpty()) {
        if (!isModalLocked(state.selection.selected, settings.modalSelect()))
          state.selection.clear();
      } else {
        settings.drawing.cancel();
      }
    }
  });

  const base = createBaseAnnotator<RuntimeAnnotation, E>(
    store,
    state.selection,
    undoStack,
    adapter as FormatAdapter<RuntimeAnnotation, E>
  );

  /*************************/
  /*      External API     */
  /*************************/

  const cancelDrawing = () => settings.drawing.cancel();

  const registerDrawingTool: ImageAnnotator['registerDrawingTool'] = (name, component, opts) =>
    toolRegistry.register(name, { component, opts });

  const registerShapeEditor: ImageAnnotator['registerShapeEditor'] = (match, component, opts) =>
    editorRegistry.register(match, { component, opts });

  const setDrawingEnabled = (enabled: boolean) => {
    settings.drawing.setEnabled(enabled);

    // Make the tool available right away, rather than after deselecting
    if (enabled) {
      state.hover.set(null);
      state.selection.clear();
    }
  }

  const setDrawingMode = (mode: DrawingMode) => {
    if (mode !== 'click' && mode !== 'drag')
      throw new Error(`Invalid drawing mode: ${mode}`);

    settings.drawing.setMode(mode);
  }

  const setDrawingTool = (name: DrawingTool) => {
    if (!toolRegistry.get(name))
      throw new Error(`No drawing tool named "${name}"`);

    settings.drawing.setTool(name);
  }

  const setFilter = (filter: AnnotationFilter | undefined) =>
    settings.setFilter(filter);

  const setModalSelect = (enabled: boolean) => settings.setModalSelect(enabled);

  const setStyle = (style: DrawingStyleExpression<RuntimeAnnotation> | undefined) =>
    settings.setStyle(style);

  const setUser = (user: User) => settings.setUser(user);

  const setVisible = (visible: boolean) => settings.setVisible(visible);

  let destroyed = false;

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;

    // Plugins first, while everything they depend on still works
    plugins.destroy();
    unsubscribeTools();

    keyboardCommands.destroy();
    clientBounds.destroy();

    disposeLayer();
    unwrap();

    lifecycle.destroy();
    undoStack.destroy();
    state.destroy();
  }

  const anno: ImageAnnotator<RuntimeAnnotation, E> = {
    ...base,
    element: container,
    addPlugin: (plugin, ...opts) => plugins.add(anno, plugin, ...opts),
    cancelDrawing,
    destroy,
    getDrawingTool: () => settings.drawing.current.tool,
    getUser: () => settings.user(),
    isDrawingEnabled: () => settings.drawing.current.enabled,
    listDrawingTools: toolRegistry.keys,
    observeAnnotationClientBounds: clientBounds.observe,
    off: lifecycle.off,
    on: lifecycle.on,
    registerDrawingTool,
    registerShapeEditor,
    setDrawingEnabled,
    setDrawingMode,
    setDrawingTool,
    setFilter,
    setModalSelect,
    setStyle,
    setUser,
    setVisible,
    state,
    store
  };

  return anno as unknown as ImageAnnotator<I, E>;
}
