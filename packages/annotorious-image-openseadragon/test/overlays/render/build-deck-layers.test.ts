import { Matrix4 } from '@math.gl/core/matrix';
import { describe, expect, it } from 'vitest';
import type { RenderRow, RenderStyle } from '../../../src/overlays/render/deck-overlay-utils';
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
  const other: RenderRow = { ...row, id: 'annotation-2', annotationId: 'annotation-2' };

  const hovered = {
    annotationId: 'annotation-1',
    style: {
      fillColor: [0, 255, 0, 10],
      lineColor: [0, 0, 255, 20],
      lineWidth: 5
    } satisfies RenderStyle
  };

  it('renders all rows of the hovered annotation in the hover style', () => {
    const parts = [row, { ...row, id: 'annotation-1:part' }, other];

    const [polygons, paths, points] = buildDeckLayers({
      source: 'image-1',
      polygonChunks: [parts],
      pathChunks: [parts],
      pointChunks: [parts],
      modelMatrix: new Matrix4(),
      hovered,
      hoveredPolygonChunks: [0],
      hoveredPathChunks: [0],
      hoveredPointChunks: [0]
    }).map(layer => layer.props as unknown as Record<string, (row: RenderRow) => unknown>);

    const { style } = hovered;
    const evaluate = (accessor: unknown) => parts.map(accessor as (row: RenderRow) => unknown);
    const fills = [style.fillColor, style.fillColor, other.style.fillColor];
    const lines = [style.lineColor, style.lineColor, other.style.lineColor];

    expect(evaluate(polygons!.getFillColor)).toEqual(fills);
    expect(evaluate(paths!.getColor)).toEqual(lines);
    expect(evaluate(paths!.getWidth)).toEqual([5, 5, 2]);
    expect(evaluate(points!.getFillColor)).toEqual(fills);
    expect(evaluate(points!.getLineColor)).toEqual(lines);
    expect(evaluate(points!.getLineWidth)).toEqual([5, 5, 2]);
  });

  it('creates one layer per chunk and updates only the hovered chunk', () => {
    const chunk0 = [other, other];
    const chunk1 = [row];

    const layers = buildDeckLayers({
      source: undefined,
      polygonChunks: [chunk0, chunk1],
      pathChunks: [],
      pointChunks: [],
      modelMatrix: new Matrix4(),
      hovered,
      hoveredPolygonChunks: [1]
    });

    expect(layers.map(layer => layer.id)).toEqual(['a9s-polygons--0', 'a9s-polygons--1']);
    expect(layers[0]?.props.data).toBe(chunk0);
    expect(layers[1]?.props.data).toBe(chunk1);
    expect(layers.map(layer => layer.props.updateTriggers.getFillColor)).toEqual([null, hovered]);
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
