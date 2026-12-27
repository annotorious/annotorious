import type { Annotator } from './annotator';

export interface MountedPlugin {

  unmount(): void;

}

export type AnnotatorPlugin<
  A = Annotator,
  O = void,
  P extends MountedPlugin = MountedPlugin
> = (anno: A, opts: O) => P;
