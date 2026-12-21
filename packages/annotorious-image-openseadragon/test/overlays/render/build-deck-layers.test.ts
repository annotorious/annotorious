import { Matrix4 } from '@math.gl/core';
import { describe, expect, it } from 'vitest';
import type { RenderRow } from '../../../src/overlays/render/deck-overlay-utils';
import { buildDeckLayers } from '../../../src/overlays/render/build-deck-layers';

const row: RenderRow = {
  id: 'annotation-1',
  annotationId: 'annotation-1',
  selector: {
    type: 'POINT',
    geometry: { x: 10, y: 20, bounds: { minX: 10, minY: 20, maxX: 10, maxY: 20 } }
  },
  style: {
    fillColor: [255, 0, 0, 255],
    lineColor: [0, 0, 0, 255],
    lineWidth: 2
  }
};

describe('Deck.GL layer construction', () => {
  it('routes hover locations to the matching geometry layers', () => {
    const layers = buildDeckLayers({
      source: 'image-1',
      polygonChunks: [[row]],
      pathChunks: [[row]],
      pointChunks: [[row]],
      modelMatrix: new Matrix4(),
      polygonHover: { chunk: 0, index: 1 },
      pathHover: { chunk: 0, index: 2 },
      pointHover: { chunk: 0, index: 3 }
    });

    expect(layers.map(layer => layer.id)).toEqual([
      'a9s-polygons-image-1-0',
      'a9s-paths-image-1-0',
      'a9s-points-image-1-0'
    ]);
    expect(layers.map(layer => layer.props.highlightedObjectIndex)).toEqual([1, 2, 3]);
  });

  it('creates one layer per chunk and highlights only in the hovered chunk', () => {
    const chunk0 = [row, row];
    const chunk1 = [row];

    const layers = buildDeckLayers({
      source: undefined,
      polygonChunks: [chunk0, chunk1],
      pathChunks: [],
      pointChunks: [],
      modelMatrix: new Matrix4(),
      polygonHover: { chunk: 1, index: 0 }
    });

    expect(layers.map(layer => layer.id)).toEqual(['a9s-polygons--0', 'a9s-polygons--1']);
    expect(layers[0]?.props.data).toBe(chunk0);
    expect(layers[1]?.props.data).toBe(chunk1);
    expect(layers.map(layer => layer.props.highlightedObjectIndex)).toEqual([null, 0]);
  });

  it('creates no layers for empty sources', () => {
    expect(buildDeckLayers({
      source: 'image-1',
      polygonChunks: [],
      pathChunks: [],
      pointChunks: [],
      modelMatrix: new Matrix4()
    })).toEqual([]);
  });
});
