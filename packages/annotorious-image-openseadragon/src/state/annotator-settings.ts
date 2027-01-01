import { atom } from 'nanostores';
import { createAnonymousGuest } from '@annotorious/core';
import { DEFAULT_DRAWING_TOOL } from '@annotorious/core-image';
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

    cancelVersion: number;
    
  };

  modalSelect: boolean;

  multiSelect: boolean;

  style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

  filter: AnnotationFilter<Shape> | undefined;

  user: User;

  visible: boolean;

}

export type AnnotatorSettingsStore = ReturnType<typeof buildAnnotatorSettings>;

export const buildAnnotatorSettings = ({
  draftPromotion,
  drawingEnabled,
  drawingMode: initialDrawingMode,
  modalSelect = false,
  multiSelect = false,
  style: initialStyle
}: AnnotatorSettingsOptions) => {
  const values = atom<AnnotatorSettings>({
    draftPromotion,
    drawing: {
      enabled: drawingEnabled,
      mode: initialDrawingMode,
      tool: DEFAULT_DRAWING_TOOL,
      cancelVersion: 0
    },
    modalSelect,
    multiSelect,
    style: initialStyle,
    filter: undefined,
    user: createAnonymousGuest(),
    visible: true
  });

  const updateDrawing = (changes: Partial<AnnotatorSettings['drawing']>) => {
    const current = values.get();
    values.set({ ...current, drawing: { ...current.drawing, ...changes } });
  };

  return {
    get current() { return values.get(); },
    subscribe: values.subscribe.bind(values),
    drawing: {
      get current() { return values.get().drawing; },
      cancel: () => updateDrawing({ cancelVersion: values.get().drawing.cancelVersion + 1 }),
      setEnabled: (enabled: boolean) => updateDrawing({ enabled }),
      setMode: (mode: DrawingMode) => updateDrawing({ mode }),
      setTool: (tool: DrawingTool) => updateDrawing({ tool })
    },
    modalSelect: () => values.get().modalSelect,
    multiSelect: () => values.get().multiSelect,
    style: () => values.get().style,
    filter: () => values.get().filter,
    user: () => values.get().user,
    visible: () => values.get().visible,
    setModalSelect: (modalSelect: boolean) => {
      values.set({ ...values.get(), modalSelect });
    },
    setStyle: (style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined) => {
      values.set({ ...values.get(), style });
    },
    setFilter: (filter: AnnotationFilter<Shape> | undefined) => {
      values.set({ ...values.get(), filter });
    },
    setUser: (user: User) => {
      values.set({ ...values.get(), user });
    },
    setVisible: (visible: boolean) => {
      values.set({ ...values.get(), visible });
    }
  };
}
