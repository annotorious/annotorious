import { atom } from 'nanostores';
import { createAnonymousGuest } from '@annotorious/core';
import type { AnnotationFilter, DrawingStyleExpression, User } from '@annotorious/core';
import type {
  DraftPromotion,
  DrawingMode,
  DrawingTool,
  RuntimeImageAnnotation,
  Shape
} from '@annotorious/core-image';

interface AnnotatorSettingsOptions {

  draftPromotion: DraftPromotion;

  drawingEnabled: boolean;

  drawingMode: DrawingMode;

  modalSelect?: boolean | undefined;

  multiSelect?: boolean | undefined;

  style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

}

export interface AnnotatorSettings {

  draftPromotion: DraftPromotion;

  drawing: {

    enabled: boolean;

    mode: DrawingMode;

    tool: DrawingTool;

    /** Incremented on every cancelDrawing call, so that the tool remounts **/
    cancelVersion: number;

  };

  filter: AnnotationFilter<Shape> | undefined;

  modalSelect: boolean;

  multiSelect: boolean;

  /** Incremented when tools or editors get registered through the annotator **/
  registryVersion: number;

  style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

  user: User;

  visible: boolean;

}

export type AnnotatorSettingsStore = ReturnType<typeof buildAnnotatorSettings>;

/**
 * Annotator settings, as a nanostore. The external API reads and writes them
 * synchronously, the annotation layer subscribes to them reactively.
 */
export const buildAnnotatorSettings = ({
  draftPromotion,
  drawingEnabled,
  drawingMode,
  modalSelect = false,
  multiSelect = false,
  style
}: AnnotatorSettingsOptions) => {
  const values = atom<AnnotatorSettings>({
    draftPromotion,
    drawing: {
      enabled: drawingEnabled,
      mode: drawingMode,
      tool: 'rectangle',
      cancelVersion: 0
    },
    filter: undefined,
    modalSelect,
    multiSelect,
    registryVersion: 0,
    style,
    user: createAnonymousGuest(),
    visible: true
  });

  const update = (changes: Partial<AnnotatorSettings>) =>
    values.set({ ...values.get(), ...changes });

  const updateDrawing = (changes: Partial<AnnotatorSettings['drawing']>) =>
    update({ drawing: { ...values.get().drawing, ...changes } });

  return {
    subscribe: values.subscribe.bind(values),
    get current() { return values.get(); },
    drawing: {
      get current() { return values.get().drawing; },
      cancel: () => updateDrawing({ cancelVersion: values.get().drawing.cancelVersion + 1 }),
      setEnabled: (enabled: boolean) => updateDrawing({ enabled }),
      setMode: (mode: DrawingMode) => updateDrawing({ mode }),
      setTool: (tool: DrawingTool) => updateDrawing({ tool })
    },
    filter: () => values.get().filter,
    modalSelect: () => values.get().modalSelect,
    multiSelect: () => values.get().multiSelect,
    style: () => values.get().style,
    user: () => values.get().user,
    visible: () => values.get().visible,
    refreshRegistry: () => update({ registryVersion: values.get().registryVersion + 1 }),
    setFilter: (filter: AnnotationFilter<Shape> | undefined) => update({ filter }),
    setStyle: (style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined) => update({ style }),
    setUser: (user: User) => update({ user }),
    setVisible: (visible: boolean) => update({ visible })
  };
}
