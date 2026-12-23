import { render } from '@solidjs/web';
import type { Component } from 'solid-js';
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
  listDrawingTools,
  registerEditor,
  registerTool,
  type AnnotoriousImageOpts,
  type DrawingMode,
  type DrawingTool,
  type DrawingToolConfigOptions,
  type DrawingToolProps,
  type EditorImplementationProps,
  type ImageAnnotation,
  type RuntimeImageAnnotation,
  type Shape,
  type ShapeType
} from '@annotorious/core-image';
import { attachKeyboardCommands } from './keyboard-commands';
import { AnnotationLayer } from './layer';
import { buildAnnotatorSettings } from './state';
import { resolveImage, wrapImage, type AnnotatableImage } from './utils';

import '@annotorious/core-image/style.css';
import './annotorious.css';

export type EditorConfigOptions = Parameters<typeof registerEditor>[2];

export interface ImageAnnotator<
  I extends ImageAnnotation = ImageAnnotation,
  E = I
> extends Annotator<RuntimeImageAnnotation, E> {

  /** The container element that wraps the image and the annotation layer **/
  element: HTMLDivElement;

  /** Cancels the shape the user is currently drawing, if any **/
  cancelDrawing(): void;

  getDrawingTool(): string;

  isDrawingEnabled(): boolean;

  listDrawingTools(): string[];

  /**
   * Registers a drawing tool. Note that the tool registry is shared by all
   * annotators on the page.
   */
  registerDrawingTool(name: string, tool: Component<DrawingToolProps>, opts?: DrawingToolConfigOptions): void;

  /**
   * Registers an editor for a shape type. Note that the editor registry is
   * shared by all annotators on the page.
   */
  registerShapeEditor(shapeType: ShapeType, editor: Component<EditorImplementationProps>, opts?: EditorConfigOptions): void;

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

  const { container, unwrap } = wrapImage(img);

  const disposeLayer = render(() => (
    <AnnotationLayer
      container={container}
      image={img}
      store={store}
      state={state}
      settings={settings}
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

  const registerDrawingTool = (name: string, tool: Component<DrawingToolProps>, opts?: DrawingToolConfigOptions) => {
    registerTool(name, tool, opts);
    settings.refreshRegistry();
  }

  const registerShapeEditor = (shapeType: ShapeType, editor: Component<EditorImplementationProps>, opts?: EditorConfigOptions) => {
    registerEditor(shapeType, editor, opts);
    settings.refreshRegistry();
  }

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
    if (!getTool(name))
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

    keyboardCommands.destroy();

    // Move the image out first: disposing the Solid root clears the container
    unwrap();
    disposeLayer();

    lifecycle.destroy();
    undoStack.destroy();
    state.destroy();
  }

  return {
    ...base,
    element: container,
    cancelDrawing,
    destroy,
    getDrawingTool: () => settings.drawing.current.tool,
    getUser: () => settings.user() as U,
    isDrawingEnabled: () => settings.drawing.current.enabled,
    listDrawingTools,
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
}
