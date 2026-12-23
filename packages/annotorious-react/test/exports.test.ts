import { describe, expect, it } from 'vitest';

// Note: @annotorious/react/openseadragon can't be imported in a plain Node
// environment, since OpenSeadragon accesses `document` on import.

describe('entry points', () => {

  it('@annotorious/react exports the public API', async () => {
    const mod = await import('../src/index');

    expect(Object.keys(mod).sort()).toEqual([
      'Annotorious',
      'AnnotoriousPlugin',
      'Origin',
      'UserSelectAction',
      'createAnonymousGuest',
      'useAnnotation',
      'useAnnotationState',
      'useAnnotations',
      'useAnnotator',
      'useHover',
      'useLifecycleEvent',
      'usePlugin',
      'useSelection',
      'useStoreObserver'
    ]);
  });

});
