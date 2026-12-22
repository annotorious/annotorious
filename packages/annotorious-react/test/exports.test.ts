import { describe, expect, it } from 'vitest';

// Note: @annotorious/react/openseadragon can't be imported in a plain Node
// environment, since OpenSeadragon accesses `document` on import.

describe('entry points', () => {

  it('@annotorious/react loads', async () => {
    const mod = await import('../src/index');
    expect(mod.AnnotoriousProvider).toBeTypeOf('function');
    expect(mod.useAnnotator).toBeTypeOf('function');
  });

});
