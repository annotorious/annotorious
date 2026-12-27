import { describe, expect, it, vi } from 'vitest';
import type OpenSeadragon from 'openseadragon';
import { replaceTileSources } from '../../../src/openseadragon/internal/replace-tile-sources';

const createFakeViewer = () => {
  const added: Record<string, unknown>[] = [];

  const viewer = {
    world: { removeAll: vi.fn() },
    viewport: { goHome: vi.fn() },
    addTiledImage: vi.fn((spec: Record<string, unknown>) => added.push(spec))
  };

  return {
    viewer: viewer as unknown as OpenSeadragon.Viewer,
    removeAll: viewer.world.removeAll,
    goHome: viewer.viewport.goHome,
    added,
    // Simulates OpenSeadragon finishing to load each image
    loadAll: () => added.forEach(spec => (spec.success as () => void)())
  };
}

describe('replaceTileSources', () => {

  it('replaces a single tile source, and resets the viewport', () => {
    const fake = createFakeViewer();

    replaceTileSources(fake.viewer, 'page-2.dzi');

    expect(fake.removeAll).toHaveBeenCalledOnce();
    expect(fake.added).toHaveLength(1);
    expect(fake.added[0]).toMatchObject({ tileSource: 'page-2.dzi', index: 0 });

    fake.loadAll();
    expect(fake.goHome).toHaveBeenCalledOnce();
  });

  it('adds multiple tile sources in order, and supports nested notation', () => {
    const fake = createFakeViewer();

    replaceTileSources(fake.viewer, [
      'a.dzi',
      { tileSource: 'b.dzi', x: 1, opacity: 0.5 }
    ] as OpenSeadragon.Options['tileSources']);

    expect(fake.added[0]).toMatchObject({ tileSource: 'a.dzi', index: 0 });
    expect(fake.added[1]).toMatchObject({ tileSource: 'b.dzi', x: 1, opacity: 0.5, index: 1 });

    // Only the first image resets the viewport
    fake.loadAll();
    expect(fake.goHome).toHaveBeenCalledOnce();
  });

  it('clears the viewer if there are no tile sources', () => {
    const fake = createFakeViewer();

    replaceTileSources(fake.viewer, undefined);

    expect(fake.removeAll).toHaveBeenCalledOnce();
    expect(fake.added).toHaveLength(0);
  });

});
