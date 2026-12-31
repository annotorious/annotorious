import type { DrawingMode } from './components/tools';
import type { ImageAnnotation } from './model';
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
   * @default 'click' ('drag' on touch devices)
   */
  drawingMode?: DrawingMode;

  initialHistory?: History<RuntimeAnnotation<SelectorOf<I>, UserOf<I>>>;

  /**
   * Modal selection mode **will not change or de-select the selected
   * annotation if another annotation or empty space is clicked**. 
   * This means that the user is no longer able to de-select, until a
   * programmatic de-select is triggered by the host app. Use this 
   * mode to build your own modal popups.
   *
   * With `multiSelect`, the user can still add annotations with a modifier 
   * key. While multiple annotations are selected, clicks work as usual.
   *
   * @default false
   */
  modalSelect?: boolean;

  /**
   * Enable modifier-key multi-selection.
   *
   * @default false
   */
  multiSelect?: boolean;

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