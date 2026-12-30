import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPluginManager, type Annotator, type AnnotatorPlugin } from '../../src/model';

const anno = { id: 'anno' };

afterEach(() => vi.restoreAllMocks());

describe('plugin manager', () => {

  it('mounts a plugin with the annotator and options, and returns its instance', () => {
    const plugins = createPluginManager();

    const instance = { count: 1, destroy: vi.fn() };
    const plugin = vi.fn((_: typeof anno, _opts: { start: number }) => instance);

    expect(plugins.add(anno, plugin, { start: 1 })).toBe(instance);
    expect(plugin).toHaveBeenCalledExactlyOnceWith(anno, { start: 1 });
  });

  it('destroys all plugins, last one first', () => {
    const plugins = createPluginManager();
    const order: string[] = [];

    plugins.add(anno, () => ({ destroy: () => { order.push('a'); } }));
    plugins.add(anno, () => ({ destroy: () => { order.push('b'); } }));
    plugins.destroy();

    expect(order).toEqual(['b', 'a']);
  });

  it('destroys each plugin only once', () => {
    const plugins = createPluginManager();
    const destroy = vi.fn();

    const instance = plugins.add(anno, () => ({ destroy }));
    instance.destroy();
    instance.destroy();
    plugins.destroy();

    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('supports class instances', () => {
    class Plugin {
      #destroyed = false;
      get destroyed() { return this.#destroyed; }
      destroy() { this.#destroyed = true; }
    }

    const instance = createPluginManager().add(anno, () => new Plugin());
    instance.destroy();

    expect(instance.destroyed).toBe(true);
  });

  it('destroys the remaining plugins if one fails', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const plugins = createPluginManager();
    const destroy = vi.fn();

    plugins.add(anno, () => ({ destroy }));
    plugins.add(anno, () => ({ destroy: () => { throw new Error('failed'); } }));
    plugins.destroy();

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it('rejects plugins that cannot be destroyed, such as v3 plugins', () => {
    const plugins = createPluginManager();
    expect(() => plugins.add(anno, (() => undefined) as any)).toThrow('Invalid plugin');
    expect(() => plugins.add(anno, (() => ({ unmount: () => {} })) as any)).toThrow('Invalid plugin');
  });

  it('type-checks plugins against the annotator (checked by tsc)', () => {
    interface ViewerAnnotator extends Annotator { viewer: string }

    const check = (generic: Annotator, specific: ViewerAnnotator) => {
      const minimal = (_: Pick<Annotator, 'store'>, opts: { name?: string } = {}) => ({ name: opts.name, destroy() {} });
      const viewerOnly = (_: ViewerAnnotator, opts: { zoom: number }) => ({ ...opts, destroy() {} });
      const declared: AnnotatorPlugin = () => ({ destroy() {} });

      generic.addPlugin(minimal);
      generic.addPlugin(declared);
      specific.addPlugin(minimal, { name: 'test' }).name satisfies string | undefined;
      specific.addPlugin(viewerOnly, { zoom: 1 }).zoom satisfies number;

      // @ts-expect-error the plugin needs a different annotator
      generic.addPlugin(viewerOnly, { zoom: 1 });
      // @ts-expect-error missing options
      specific.addPlugin(viewerOnly);
      // @ts-expect-error wrong options
      specific.addPlugin(viewerOnly, { zoom: 'in' });
      // @ts-expect-error nothing to destroy
      generic.addPlugin(() => ({}));
    }

    expect(check).toBeDefined();
  });

});
