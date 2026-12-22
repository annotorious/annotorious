import { createMemo, from, type Accessor } from 'solid-js';
import type { DraftPromotion, DrawingMode, DrawingTool } from '@annotorious/core-image';
import type { AnnotatorSettings, AnnotatorSettingsStore } from '../state/annotator-settings';

export interface DrawingSettings {

  draftPromotion: Accessor<DraftPromotion>;

  enabled: Accessor<boolean>;

  mode: Accessor<DrawingMode>;

  tool: Accessor<DrawingTool>;

  cancelVersion: Accessor<number>;

}

export const createEditOverlaySettings = (annotatorSettings: AnnotatorSettingsStore) => {
  const settings = createMemo(() => from<AnnotatorSettings>(next => annotatorSettings.subscribe(next)));

  const drawing: DrawingSettings = {
    draftPromotion: createMemo(() => settings().draftPromotion),
    enabled: createMemo(() => settings().drawing.enabled),
    mode: createMemo(() => settings().drawing.mode),
    tool: createMemo(() => settings().drawing.tool),
    cancelVersion: createMemo(() => settings().drawing.cancelVersion)
  };

  return { 
    drawing, 
    snapper: () => settings().snapper,
    style: () => settings().style 
  };
}
