import { render } from '@solidjs/web';
import { attachKeyboardCommands } from './events/keyboard-events';
import { AnnotationOverlay } from './overlay';
import { buildAnnotatorSettings } from './state';
import { resolveImage, wrapImage, type AnnotatableImage } from './utils';
import {
  createAnnotationStateStore,
  createBaseAnnotator,
  createLifecycleObserver,
  createPluginManager,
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
  createEditorRegistry,
  createImageAnnotationStore,
  createToolRegistry,
  DEFAULT_DRAWING_TOOL,
  fillDefaults,
  type AnnotoriousImageOpts,
  type DrawingMode,
  type DrawingTool,
  type ImageAnnotation,
  type RuntimeImageAnnotation,
  type Shape,
  type ToolHost
} from '@annotorious/core-image';

import '@annotorious/core-image/style.css';
import './annotorious.css';

export interface ImageAnnotator<
  I extends ImageAnnotation = ImageAnnotation,
  E = I
> extends Annotator<RuntimeImageAnnotation, E>, ToolHost {

  /** The container element that wraps the image and the annotation layer **/
  element: HTMLDivElement;

  /** Cancels the shape the user is currently drawing, if any **/
  cancelDrawing(): void;

  getDrawingTool(): string;

  isDrawingEnabled(): boolean;

  listDrawingTools(): string[];

  setDrawingEnabled(enabled: boolean): void;

  setDrawingMode(mode: DrawingMode): void;

  setDrawingTool(name: DrawingTool): void;

}

export const createImageAnnotator = <
  I extends ImageAnnotation = ImageAnnotation,
  E = I
>(
  image: string | AnnotatableImage,
  options: AnnotoriousImageOpts<I, E> = {}
): ImageAnnotator<I, E> => {
  const img = resolveImage(image);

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
    modalSelect: opts.modalSelect,
    multiSelect: opts.multiSelect,
    style: opts.style as DrawingStyleExpression<RuntimeImageAnnotation> | undefined
  });

  const plugins = createPluginManager();

  const toolRegistry = createToolRegistry();

  const editorRegistry = createEditorRegistry();

  // Don't leave the user without a tool if the current one gets removed
  const unsubscribeTools = toolRegistry.subscribe(() => {
    if (!toolRegistry.get(settings.drawing.current.tool))
      settings.drawing.setTool(DEFAULT_DRAWING_TOOL);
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
    adapter
  );

  const { container, unwrap } = wrapImage(img);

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
  ), container);

  const keyboardCommands = attachKeyboardCommands(container, undoStack, {
    undoRedoKeys: opts.undoRedoKeys,
    onEscape: () => {
      if (!state.selection.isEmpty()) {
        // In modal mode, only the host application can deselect
        if (!settings.modalSelect())
          state.selection.clear();
      } else {
        settings.drawing.cancel();
      }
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
  /*************************/

  const cancelDrawing = () => settings.drawing.cancel();

  const registerDrawingTool: ToolHost['registerDrawingTool'] = (name, component, opts) =>
    toolRegistry.register(name, { component, opts });

  const registerShapeEditor: ToolHost['registerShapeEditor'] = (shapeType, component, opts) =>
    editorRegistry.register(shapeType, { component, opts });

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

  const setFilter = (filter: AnnotationFilter<G, U> | undefined) =>
    settings.setFilter(filter as AnnotationFilter<Shape> | undefined);

  const setStyle = (style: DrawingStyleExpression<I> | undefined) =>
    settings.setStyle(style as DrawingStyleExpression<RuntimeImageAnnotation> | undefined);

  const setUser = (user: U) => settings.setUser(user);

  const setVisible = (visible: boolean) => settings.setVisible(visible);

  let destroyed = false;

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;

    // Plugins first, while everything they depend on still works
    plugins.destroy();
    unsubscribeTools();

    keyboardCommands.destroy();

    // Move the image out first: disposing the Solid root clears the container
    unwrap();
    disposeLayer();

    lifecycle.destroy();
    undoStack.destroy();
    state.destroy();
  }

  const anno = {
    ...base,
    element: container,
    addPlugin: (plugin, ...opts) => plugins.add(anno, plugin, ...opts),
    cancelDrawing,
    destroy,
    getDrawingTool: () => settings.drawing.current.tool,
    getUser: () => settings.user() as U,
    isDrawingEnabled: () => settings.drawing.current.enabled,
    listDrawingTools: toolRegistry.keys,
    off: lifecycle.off,
    on: lifecycle.on,
    registerDrawingTool,
    registerShapeEditor,
    setDrawingEnabled,
    setDrawingMode,
    setDrawingTool,
    setFilter,
    setStyle,
    setUser,
    setVisible,
    state,
    store
  } as ImageAnnotator<I, E>;

  return anno;
}
