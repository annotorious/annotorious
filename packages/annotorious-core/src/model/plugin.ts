import type { Annotator } from './annotator';

/**
 * Returned by a plugin's mount function.
 */
export interface MountedPlugin {

  /** Detaches the plugin from the annotator, and releases all resources. **/
  unmount(): void;

}

/**
 * An Annotorious plugin: a function that mounts onto an annotator, and returns 
 * a handle for unmounting it. By convention, plugin functions are named `mountXyz`.
 * 
 * Plugins should declare only the annotator capabilities they need (e.g. 
 * `Pick<Annotator, 'store'>`), so that they work with any compatible annotator.
 * 
 * @typeParam A - the annotator (or the subset of its interface) the plugin requires
 * @typeParam O - plugin options
 * @typeParam P - the plugin handle, which may expose additional plugin API
 */
export type AnnotatorPlugin<
  A = Annotator,
  O = void,
  P extends MountedPlugin = MountedPlugin
> = (anno: A, opts: O) => P;
