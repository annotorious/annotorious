import type { DrawingMode } from './components/tools';
import type { ImageAnnotation } from './model';
import type { Snapper } from './snapping';
import type { 
  Annotation, 
  DrawingStyleExpression, 
  FormatAdapter, 
  History, 
  RuntimeAnnotation, 
  SelectorOf, 
  UserOf, 
  UserSelectActionExpression 
} from '@annotorious/core';

export interface AnnotoriousImageOpts<I extends Annotation = ImageAnnotation, E extends unknown = I> {

  adapter?: FormatAdapter<I, E> | undefined;

  /** @default 'auto' */
  draftPromotion?: DraftPromotion;

  /**
   * @default false
   */
  drawingEnabled?: boolean;

  /** 
   * **click** starts drawing on single click, user cannot select unless 
   * drawingEnabled = false.
   * 
   * **drag** starts drawing on drag, single click always selects.
   * 
   * @default 'drag'
   */
  drawingMode?: DrawingMode;

  initialHistory?: History<RuntimeAnnotation<SelectorOf<I>, UserOf<I>>>;

  /**
   * Modal selection mode **will not change or de-select the current
   * selection if another annotation or empty space is clicked**. 
   * This means that the user is no longer able to de-select, until a
   * programmatic de-select is triggered by the host app. Use this 
   * mode to build your own modal popups.
   */
  modalSelect?: boolean;

  /**
   * Enable modifier-key multi-selection.
   *
   * @default false
   */
  multiSelect?: boolean;

  /**
   * Snaps points while drawing and editing, e.g. to a grid or to
   * the vertices of other annotations. Users can hold the Alt
   * key to temporarily bypass snapping.
   */
  snapper?: Snapper;

  style?: DrawingStyleExpression<I>;

  /**
   * Enable undo/redo keyboard shortcuts.
   * 
   * @default true
   */
  undoRedoKeys?: boolean;

  userSelectAction?: UserSelectActionExpression<E>;

}

export type DraftPromotion = 'auto' | 'controlled';

type DefaultedKeys = 'draftPromotion' | 'drawingEnabled' | 'drawingMode' | 'undoRedoKeys' | 'userSelectAction';

export const fillDefaults = <I extends Annotation = ImageAnnotation, E extends unknown = I> (
  opts: AnnotoriousImageOpts<I, E>,
  defaults: Required<Pick<AnnotoriousImageOpts<I, E>, DefaultedKeys>>
): AnnotoriousImageOpts<I, E> & Required<Pick<AnnotoriousImageOpts<I, E>, DefaultedKeys>> => ({
  ...opts,
  draftPromotion: opts.draftPromotion || defaults.draftPromotion,
  drawingEnabled: opts.drawingEnabled === undefined ? defaults.drawingEnabled : opts.drawingEnabled,
  drawingMode: opts.drawingMode || defaults.drawingMode,
  undoRedoKeys: opts.undoRedoKeys === undefined ? defaults.undoRedoKeys : opts.undoRedoKeys,
  userSelectAction: opts.userSelectAction || defaults.userSelectAction
});