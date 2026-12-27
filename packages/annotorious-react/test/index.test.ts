import { describe, expect, it } from 'vitest';

// Runs in plain Node: the main entry point must be safe to import on a server. 
// (Not true for @annotorious/react/openseadragon: OpenSeadragon needs a DOM.)
describe('@annotorious/react', () => {

  it('exports the public API', async () => {
    const mod = await import('../src');

    expect(Object.keys(mod).sort()).toEqual([
      'Annotorious',
      'AnnotoriousContext',
      'AnnotoriousPlugin',
      'Origin',
      'UserSelectAction',
      'createAnonymousGuest',
      'useAnnotation',
      'useAnnotationState',
      'useAnnotations',
      'useAnnotator',
      'useAnnotoriousContext',
      'useHover',
      'useLifecycleEvent',
      'usePlugin',
      'useSelection',
      'useStoreObserver'
    ]);
  });

});
