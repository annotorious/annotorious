import { createMemo, from, type Accessor } from 'solid-js';
import type { DraftPromotion, DrawingMode, DrawingTool } from '@annotorious/core-image';
import type { AnnotatorSettings, AnnotatorSettingsStore } from '../state/annotator-settings';

export interface DrawingSettings {

  enabled: Accessor<boolean>;

  mode: Accessor<DrawingMode>;

  draftPromotion: Accessor<DraftPromotion>;

  currentMode(): DrawingMode;

  tool: Accessor<DrawingTool>;

  cancelVersion: Accessor<number>;

}

export const createEditOverlaySettings = (annotatorSettings: AnnotatorSettingsStore) => {
  const settings = createMemo(() => from<AnnotatorSettings>(next => annotatorSettings.subscribe(next)));

  const drawing: DrawingSettings = {
    enabled: createMemo(() => settings().drawing.enabled),
    mode: createMemo(() => settings().drawing.mode),
    draftPromotion: createMemo(() => settings().drawing.draftPromotion),
    currentMode: () => annotatorSettings.drawing.current.mode,
    tool: createMemo(() => settings().drawing.tool),
    cancelVersion: createMemo(() => settings().drawing.cancelVersion)
  };

  return { drawing, style: () => settings().style };
}
