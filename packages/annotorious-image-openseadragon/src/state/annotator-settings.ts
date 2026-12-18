import { atom } from 'nanostores';
import { createAnonymousGuest } from '@annotorious/core';
import type { AnnotationFilter, DrawingStyleExpression, User } from '@annotorious/core';
import type {
  DrawingMode,
  DrawingTool,
  DraftPromotion,
  RuntimeImageAnnotation,
  Shape
} from '@annotorious/core-image';

interface AnnotatorSettingsOptions {

  drawingEnabled: boolean;

  drawingMode: DrawingMode;

  draftPromotion?: DraftPromotion;

  multiSelect?: boolean | undefined;

  style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

}

export interface AnnotatorSettings {

  drawing: {

    enabled: boolean;

    mode: DrawingMode;

    draftPromotion: DraftPromotion;

    tool: DrawingTool;

    cancelVersion: number;
    
  };

  multiSelect: boolean;

  style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

  filter: AnnotationFilter<Shape> | undefined;

  user: User;

}

export type AnnotatorSettingsStore = ReturnType<typeof buildAnnotatorSettings>;

export const buildAnnotatorSettings = ({
  drawingEnabled,
  drawingMode: initialDrawingMode,
  draftPromotion = 'auto',
  multiSelect = false,
  style: initialStyle
}: AnnotatorSettingsOptions) => {
  const values = atom<AnnotatorSettings>({
    drawing: {
      enabled: drawingEnabled,
      mode: initialDrawingMode,
      draftPromotion,
      tool: 'rectangle',
      cancelVersion: 0
    },
    multiSelect,
    style: initialStyle,
    filter: undefined,
    user: createAnonymousGuest()
  });

  const updateDrawing = (changes: Partial<AnnotatorSettings['drawing']>) => {
    const current = values.get();
    values.set({ ...current, drawing: { ...current.drawing, ...changes } });
  };

  return {
    subscribe: values.subscribe.bind(values),
    drawing: {
      get current() { return values.get().drawing; },
      cancel: () => updateDrawing({ cancelVersion: values.get().drawing.cancelVersion + 1 }),
      setEnabled: (enabled: boolean) => updateDrawing({ enabled }),
      setMode: (mode: DrawingMode) => updateDrawing({ mode }),
      setTool: (tool: DrawingTool) => updateDrawing({ tool })
    },
    multiSelect: () => values.get().multiSelect,
    style: () => values.get().style,
    filter: () => values.get().filter,
    user: () => values.get().user,
    setStyle: (style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined) => {
      values.set({ ...values.get(), style });
    },
    setFilter: (filter: AnnotationFilter<Shape> | undefined) => {
      values.set({ ...values.get(), filter });
    },
    setUser: (user: User) => {
      values.set({ ...values.get(), user });
    }
  };
}
