import type { Shape } from '../../model';
import type { Transform } from '../transform';

export type DrawingTool = 'point' | 'rectangle' | 'polygon' | (string & {});

export type DrawingMode = 'click' | 'drag';

/** Global configuration options **/
export type DrawingToolConfigOptions<T extends Record<string, unknown> = Record<string, unknown>> = T | undefined;

/** Tool component props at runtime **/
export interface DrawingToolProps {

  drawingMode: DrawingMode;
  
  transform: Transform;

  viewportScale: number;

  opts?: DrawingToolConfigOptions;

  addEventListener(type: string, fn: EventListener, capture?: boolean): void;

  /** Begin a draft with its initial shape. */
  onStart?(shape: Shape): void;

  /** Update the shape of the active draft. */
  onUpdate?(shape: Shape): void;

  /** Discard the active draft. */
  onCancel?(): void;

  onCreate(shape: Shape): void;

}