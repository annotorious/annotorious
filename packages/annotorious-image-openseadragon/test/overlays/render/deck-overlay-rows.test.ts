import { describe, expect, it } from 'vitest';
import { createOverlayRows } from '../../../src/overlays/render/deck-overlay-rows';
import { 
  createAnnotationRows, 
  resolveRenderStyle, 
  type AnnotationRows,
  type RenderRow
} from '../../../src/overlays/render/deck-overlay-utils';

const pointRows = (id: string, x = 10) => createAnnotationRows(id, {
  type: 'POINT',
  geometry: { x, y: 10, bounds: { minX: x, minY: 10, maxX: x, maxY: 10 } }
}, resolveRenderStyle());

const rectangleRows = (id: string) => createAnnotationRows(id, {
  type: 'RECTANGLE',
  geometry: { x: 0, y: 0, w: 10, h: 10, bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 } }
}, resolveRenderStyle());

const count = (chunks: readonly (readonly RenderRow[])[]) =>
  chunks.reduce((sum, chunk) => sum + chunk.length, 0);

const ids = (chunks: readonly (readonly RenderRow[])[]) =>
  chunks.map(chunk => chunk.map(row => row.id));

describe('render row manager', () => {
  it('keeps chunk identity and hover locations in sync after batch insertion, update and removal', () => {
    const manager = createOverlayRows(2);
    const batch: AnnotationRows = { points: [], polygons: [], paths: [] };
    ['a', 'b', 'c'].forEach(id => manager.collect(batch, id, 'image', pointRows(id)));
    manager.upsertBatch('image', batch);

    const before = manager.layerData('image', 'c');
    expect(ids(before.pointChunks)).toEqual([['a', 'b'], ['c']]);
    expect(before.pointHover).toEqual({ chunk: 1, index: 0 });
    const [beforeFirst, beforeSecond] = before.pointChunks;

    manager.write('b', 'image', () => pointRows('b', 20));
    const updated = manager.layerData('image', 'b');
    expect(updated.pointChunks[0]).not.toBe(beforeFirst);
    expect(updated.pointChunks[1]).toBe(beforeSecond);
    expect(updated.pointHover).toEqual({ chunk: 0, index: 1 });

    manager.remove('a');
    const remaining = manager.layerData('image', 'c');
    expect(ids(remaining.pointChunks)).toEqual([['c', 'b']]);
    expect(remaining.pointHover).toEqual({ chunk: 0, index: 0 });
  });

  it('replaces geometry rows and moves drafts between sources', () => {
    const manager = createOverlayRows();
    manager.write('draft:d', undefined, () => pointRows('draft:d'));
    manager.write('draft:d', undefined, () => rectangleRows('draft:d'));
    const changed = manager.layerData(undefined, 'draft:d');
    expect(count(changed.pointChunks)).toBe(0);
    expect(count(changed.polygonChunks)).toBe(1);
    expect(changed.pathHover).toEqual({ chunk: 0, index: 0 });
    expect(changed.pointHover).toBeNull();

    manager.write('draft:d', 'image', () => pointRows('draft:d'));
    expect(count(manager.layerData(undefined, 'draft:d').polygonChunks)).toBe(0);
    expect(manager.layerData('image', 'draft:d').pointHover).toEqual({ chunk: 0, index: 0 });
    manager.remove('draft:d');
    expect(count(manager.layerData('image', 'draft:d').pointChunks)).toBe(0);
  });

  it('clears only the requested source and its row identifiers', () => {
    const manager = createOverlayRows();
    manager.write('a', 'first', () => pointRows('a'));
    manager.write('b', 'second', () => pointRows('b'));
    manager.clearSource('first');

    expect(count(manager.layerData('first', 'a').pointChunks)).toBe(0);
    expect(manager.layerData('second', 'b').pointHover).toEqual({ chunk: 0, index: 0 });
    manager.write('a', 'second', () => pointRows('a'));
    expect(manager.layerData('second', 'a').pointHover).toEqual({ chunk: 0, index: 1 });
  });
});
