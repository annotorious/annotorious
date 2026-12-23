import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { Annotator } from '@annotorious/core';
import { Annotorious, AnnotoriousPlugin, type AnnotatorPlugin } from '../src';

// A plugin that declares only the annotator capabilities it needs, with optional options
const mountLogger: AnnotatorPlugin<Pick<Annotator, 'getAnnotations'>, { prefix: string } | undefined> = 
  (anno, opts) => {
    console.log(opts?.prefix, anno.getAnnotations().length);
    return { unmount: () => {} };
  };

// A plugin that exposes additional API on its handle
const mountCounter: AnnotatorPlugin<Annotator, { start: number }, { count: number, unmount(): void }> =
  (_anno, opts) => ({ count: opts.start, unmount: () => {} });

describe('<AnnotoriousPlugin>', () => {

  it('renders nothing', () => {
    const html = renderToString(
      <Annotorious>
        <AnnotoriousPlugin plugin={mountLogger} opts={{ prefix: '>' }} />
        <AnnotoriousPlugin plugin={mountLogger} />
        <AnnotoriousPlugin 
          plugin={mountCounter} 
          opts={{ start: 1 }} 
          onLoad={instance => console.log(instance.count)} />
      </Annotorious>
    );

    expect(html).toBe('');
  });

  it('type-checks options against the plugin', () => {
    // @ts-expect-error opts must match the plugin's options type
    const wrong = <AnnotoriousPlugin plugin={mountCounter} opts={{ begin: 1 }} />;
    expect(wrong).toBeDefined();
  });

});
