import type { AnyAnnotator } from './annotator';

/** What a plugin returns: its own API (if any), and a method to remove it from the annotator **/
export interface MountedPlugin {

  destroy(): void;

}

/**
 * A plugin is a function that takes the annotator (and, optionally, an options
 * argument), and returns a `MountedPlugin`.
 *
 * `A` should only declare what the plugin really needs. That way, the plugin
 * works with every annotator that provides it. By default, a plugin works with
 * any annotator.
 */
export type AnnotatorPlugin<
  A = AnyAnnotator,
  O = void,
  P extends MountedPlugin = MountedPlugin
> = (anno: A, opts: O) => P;

/** Implements `addPlugin` for annotators, and destroys plugins along with the annotator **/
export const createPluginManager = () => {
  // In mounting order
  const mounted = new Set<MountedPlugin>();

  const add = <A, O extends unknown[], P extends MountedPlugin>(
    anno: A,
    plugin: (anno: A, ...opts: O) => P,
    ...opts: O
  ): P => {
    const instance = plugin(anno, ...opts);

    if (typeof instance?.destroy !== 'function')
      throw new Error('Invalid plugin: must return an object with a destroy() method');

    const destroyInstance = instance.destroy.bind(instance);

    // Hosts can remove a plugin at any time, through its own destroy() method.
    // Make sure that this happens only once, and that we don't hold on to it.
    instance.destroy = () => {
      if (mounted.delete(instance)) destroyInstance();
    }

    mounted.add(instance);

    return instance;
  }

  /** Destroys all plugins, last one first. A failing plugin doesn't affect the others. **/
  const destroy = () => [...mounted].reverse().forEach(instance => {
    try {
      instance.destroy();
    } catch (error) {
      console.error('Error destroying plugin', error);
    }
  });

  return { add, destroy };
}
