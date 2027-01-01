import type { AnnotationFilter } from '@annotorious/core';
import type { RuntimeDraftImageAnnotation, RuntimeImageAnnotation, Shape } from '../model';

/** Tells if the annotator currently shows the given annotation or draft **/
export type IsVisible = (item: RuntimeImageAnnotation | RuntimeDraftImageAnnotation) => boolean;

interface VisibilitySettings {

  filter: AnnotationFilter<Shape> | undefined;

  visible: boolean;

}

/** Implements `observeAnnotationFilter`, based on the annotator's settings store **/
export const observeFilter = (
  settings: { subscribe(listener: (settings: VisibilitySettings) => void): () => void },
  onChange: (isVisible: IsVisible) => void
) => settings.subscribe(({ filter, visible }) =>
  // Filters apply to annotations only
  onChange(item => visible && (item.draftId !== undefined || !filter || filter(item))));
