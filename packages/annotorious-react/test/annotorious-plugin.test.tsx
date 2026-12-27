// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Annotator } from '@annotorious/core';
import { AnnotoriousPlugin, usePlugin, type AnnotatorPlugin } from '../src';
import { createTestAnnotator, render, WithAnnotator } from './fixtures';

interface CounterOpts { start: number, onCount?(): void }

const createCounterPlugin = () => {
  const unmount = vi.fn();

  const plugin = vi.fn<AnnotatorPlugin<Annotator, CounterOpts, { count: number, unmount(): void }>>(
    (_, opts) => ({ count: opts.start, unmount }));

  return { plugin, unmount };
}

describe('usePlugin', () => {

  it('mounts the plugin, returns its handle, and unmounts it', () => {
    const annotator = createTestAnnotator();
    const { plugin, unmount: onUnmount } = createCounterPlugin();

    const Probe = () => <>{usePlugin(plugin, { start: 5 })?.count ?? 'none'}</>;

    const { container, rerender, unmount } = render(<WithAnnotator annotator={undefined}><Probe /></WithAnnotator>);
    expect(plugin).not.toHaveBeenCalled();
    expect(container.textContent).toBe('none');

    rerender(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>);
    expect(plugin).toHaveBeenCalledExactlyOnceWith(annotator, { start: 5 });
    expect(container.textContent).toBe('5');

    unmount();
    expect(onUnmount).toHaveBeenCalledTimes(1);
  });

  it('does not re-mount the plugin when options change, including inline callbacks', () => {
    const annotator = createTestAnnotator();
    const { plugin, unmount } = createCounterPlugin();

    const Probe = (props: { start: number }) => {
      usePlugin(plugin, { start: props.start, onCount: () => {} });
      return null;
    }

    const { rerender } = render(<WithAnnotator annotator={annotator}><Probe start={1} /></WithAnnotator>);
    rerender(<WithAnnotator annotator={annotator}><Probe start={2} /></WithAnnotator>);

    expect(plugin).toHaveBeenCalledTimes(1);
    expect(unmount).not.toHaveBeenCalled();
  });

});

describe('<AnnotoriousPlugin>', () => {

  it('mounts the plugin, passes the handle to onLoad, and renders nothing', () => {
    const { plugin } = createCounterPlugin();
    const onLoad = vi.fn();

    const { container } = render(
      <WithAnnotator annotator={createTestAnnotator()}>
        <AnnotoriousPlugin plugin={plugin} opts={{ start: 5 }} onLoad={onLoad} />
      </WithAnnotator>
    );

    expect(onLoad).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ count: 5 }));
    expect(container.innerHTML).toBe('');
  });

  it('type-checks options against the plugin (checked by tsc)', () => {
    const { plugin } = createCounterPlugin();

    // A plugin that declares only the annotator capabilities it needs, with optional options
    const mountLogger: AnnotatorPlugin<Pick<Annotator, 'getAnnotations'>, { prefix: string } | undefined> =
      () => ({ unmount: () => {} });

    const elements = [
      <AnnotoriousPlugin plugin={mountLogger} />,
      <AnnotoriousPlugin plugin={mountLogger} opts={{ prefix: '>' }} />,
      // @ts-expect-error opts are required if the plugin requires them
      <AnnotoriousPlugin plugin={plugin} />,
      // @ts-expect-error opts must match the plugin's options type
      <AnnotoriousPlugin plugin={plugin} opts={{ begin: 1 }} />
    ];

    expect(elements).toHaveLength(4);
  });

});
