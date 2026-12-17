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
  it('routes hover indices to the matching geometry layers', () => {
    const layers = buildDeckLayers({
      source: 'image-1',
      polygonRows: [row],
      pathRows: [row],
      pointRows: [row],
      modelMatrix: new Matrix4(),
      polygonIndex: 1,
      pathIndex: 2,
      pointIndex: 3,
      polygonDirty: () => [],
      pathDirty: () => [],
      pointDirty: () => []
    });

    expect(layers.map(layer => layer.props.highlightedObjectIndex)).toEqual([1, 2, 3]);
  });
});
