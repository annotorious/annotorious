import { atom } from 'nanostores';
import { createAnonymousGuest } from '@annotorious/core';
import type { AnnotationFilter, DrawingStyleExpression, User } from '@annotorious/core';
import type {
  DraftPromotion,
  DrawingMode,
  DrawingTool,
  RuntimeImageAnnotation,
  Shape,
  Snapper
} from '@annotorious/core-image';

interface AnnotatorSettingsOptions {

  draftPromotion: DraftPromotion;

  drawingEnabled: boolean;

  drawingMode: DrawingMode;

  multiSelect?: boolean | undefined;

  snapper?: Snapper | undefined;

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

  multiSelect: boolean;

  snapper: Snapper | undefined;

  style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

  filter: AnnotationFilter<Shape> | undefined;

  user: User;

}

export type AnnotatorSettingsStore = ReturnType<typeof buildAnnotatorSettings>;

export const buildAnnotatorSettings = ({
  draftPromotion,
  drawingEnabled,
  drawingMode: initialDrawingMode,
  multiSelect = false,
  snapper: initialSnapper,
  style: initialStyle
}: AnnotatorSettingsOptions) => {
  const values = atom<AnnotatorSettings>({
    draftPromotion,
    drawing: {
      enabled: drawingEnabled,
      mode: initialDrawingMode,
      tool: 'rectangle',
      cancelVersion: 0
    },
    multiSelect,
    snapper: initialSnapper,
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
    snapper: () => values.get().snapper,
    style: () => values.get().style,
    filter: () => values.get().filter,
    user: () => values.get().user,
    setSnapper: (snapper: Snapper | undefined) => {
      values.set({ ...values.get(), snapper });
    },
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
