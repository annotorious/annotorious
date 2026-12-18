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

export type DraftPromotion = 'auto' | 'controlled';

export interface AnnotoriousImageOpts<I extends Annotation = ImageAnnotation, E extends unknown = I> {

  adapter?: FormatAdapter<RuntimeAnnotation<SelectorOf<I>, UserOf<I>>, E> | undefined;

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

  /** @default 'auto' */
  draftPromotion?: DraftPromotion;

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

  style?: DrawingStyleExpression<I>;

  /**
   * Enable undo/redo keyboard shortcuts.
   * 
   * @default true
   */
  undoRedoKeys?: boolean;

  userSelectAction?: UserSelectActionExpression<E>;

}

type DefaultedKeys = 'drawingEnabled' | 'drawingMode' | 'draftPromotion' | 'undoRedoKeys' | 'userSelectAction';

export const fillDefaults = <I extends Annotation = ImageAnnotation, E extends unknown = I> (
  opts: AnnotoriousImageOpts<I, E>,
  defaults: Required<Pick<AnnotoriousImageOpts<I, E>, DefaultedKeys>>
): AnnotoriousImageOpts<I, E> & Required<Pick<AnnotoriousImageOpts<I, E>, DefaultedKeys>> => ({
  ...opts,
  undoRedoKeys: opts.undoRedoKeys === undefined ? defaults.undoRedoKeys : opts.undoRedoKeys,
  drawingEnabled: opts.drawingEnabled === undefined ? defaults.drawingEnabled : opts.drawingEnabled,
  drawingMode: opts.drawingMode || defaults.drawingMode,
  draftPromotion: opts.draftPromotion ?? defaults.draftPromotion,
  userSelectAction: opts.userSelectAction || defaults.userSelectAction
});