import type { DrawingMode } from './drawing-tool';
import type { RegisteredTool } from './tool-registry';

const isDrawingMode = (value: unknown): value is DrawingMode =>
  value === 'click' || value === 'drag';

/**
 * A tool can enforce a drawing mode through its registration options,
 * e.g. `anno.registerDrawingTool('freehand', FreehandTool, { drawingMode: 'drag' })`.
 * Otherwise, the annotator's preferred mode applies.
 */
export const resolveDrawingMode = (
  tool: RegisteredTool | undefined,
  preferred: DrawingMode
): DrawingMode => {
  const enforced = tool?.opts?.['drawingMode'];
  return isDrawingMode(enforced) ? enforced : preferred;
}
