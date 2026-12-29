import { useEffect, useState } from 'react';
import type { AnnotatorPlugin, MountedPlugin } from '@annotorious/core';
import { useAnnotator } from './hooks/use-annotator';
import { useIsomorphicLayoutEffect, useLatest } from './hooks/internal/use-latest';

type AnyPlugin = AnnotatorPlugin<any, any, MountedPlugin>;

type PluginOpts<F extends AnyPlugin> = Parameters<F>[1];

type PluginHandle<F extends AnyPlugin> = ReturnType<F>;

/** `opts` is optional if, and only if, the plugin's options are optional. */
type OptsArgs<F extends AnyPlugin> = undefined extends PluginOpts<F>
  ? [opts?: PluginOpts<F>]
  : [opts: PluginOpts<F>];

type OptsProps<F extends AnyPlugin> = undefined extends PluginOpts<F>
  ? { opts?: PluginOpts<F> }
  : { opts: PluginOpts<F> };

/**
 * Mounts a plugin on the annotator of the enclosing <Annotorious>.
 * 
 * Pass a stable (module-level) plugin function: a new function identity
 * re-mounts the plugin. Options apply on mount only: to re-mount the plugin 
 * with new options, change the component's `key`.
 * 
 * @example const sync = usePlugin(BroadcastSync, { channel: 'doc-1' });
 */
export const usePlugin = <F extends AnyPlugin>(
  plugin: F, 
  ...[opts]: OptsArgs<F>
): PluginHandle<F> | undefined => {
  const anno = useAnnotator();

  const optsRef = useLatest(opts);

  const [instance, setInstance] = useState<PluginHandle<F>>();

  // Layout effect, so that plugins mount before other effects run. In particular, 
  // the `tool` prop of the annotation layer may refer to a tool added by a plugin.
  useIsomorphicLayoutEffect(() => {
    if (!anno) return;

    const mounted = anno.addPlugin(plugin, optsRef.current) as PluginHandle<F>;
    setInstance(() => mounted);

    return () => {
      mounted.destroy();
      setInstance(undefined);
    };
  }, [anno, plugin, optsRef]);

  return instance;
}

export type AnnotoriousPluginProps<F extends AnyPlugin> = OptsProps<F> & {

  plugin: F;

  onLoad?(instance: PluginHandle<F>): void;

}

/**
 * Declarative form of `usePlugin`.
 * 
 * @example <AnnotoriousPlugin plugin={BroadcastSync} opts={{ channel: 'doc-1' }} />
 */
export const AnnotoriousPlugin = <F extends AnyPlugin>(props: AnnotoriousPluginProps<F>) => {
  const instance = usePlugin<F>(props.plugin, ...([props.opts] as OptsArgs<F>));

  const onLoadRef = useLatest(props.onLoad);

  useEffect(() => {
    if (instance) onLoadRef.current?.(instance);
  }, [instance, onLoadRef]);

  return null;
}
