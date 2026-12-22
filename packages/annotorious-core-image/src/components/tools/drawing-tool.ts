import type { Shape } from '../../model';
import type { SnapHelper } from '../../snapping';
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

  /** 
   * Snaps image coordinates. Apply to the points the tool places, e.g.
   * `props.snap.point(props.transform.toImageCoordinates(evt))`.
   * Returns points unchanged if snapping is off.
   */
  snap: SnapHelper;

  opts?: DrawingToolConfigOptions;

  addEventListener(type: string, fn: EventListener, capture?: boolean): void;

  /** User started drawing **/
  onStart(shape: Shape): void;

  /** User updated the shape (during drawing) **/
  onUpdate(shape: Shape): void;

  /** User canceled drawing **/
  onCancel(): void;

  /** User completed drawing **/
  onComplete(shape: Shape): void;

}