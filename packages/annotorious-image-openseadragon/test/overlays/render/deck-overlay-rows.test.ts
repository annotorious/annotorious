import { describe, expect, it } from 'vitest';
import { createOverlayRows } from '../../../src/overlays/render/deck-overlay-rows';
import { 
  createAnnotationRows, 
  resolveRenderStyle, 
  type AnnotationRows 
} from '../../../src/overlays/render/deck-overlay-utils';

const pointRows = (id: string, x = 10) => createAnnotationRows(id, {
  type: 'POINT',
  geometry: { x, y: 10, bounds: { minX: x, minY: 10, maxX: x, maxY: 10 } }
}, resolveRenderStyle());

const rectangleRows = (id: string) => createAnnotationRows(id, {
  type: 'RECTANGLE',
  geometry: { x: 0, y: 0, w: 10, h: 10, bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 } }
}, resolveRenderStyle());

describe('render row manager', () => {
  it('keeps incremental updates and hover indexes in sync after batch insertion and removal', () => {
    const manager = createOverlayRows();
    const batch: AnnotationRows = { points: [], polygons: [], paths: [] };
    manager.collect(batch, 'a', 'image', pointRows('a'));
    manager.collect(batch, 'b', 'image', pointRows('b'));
    manager.upsertBatch('image', batch);

    const before = manager.layerData('image', 'b');
    expect(before.pointIndex).toBe(1);
    before.pointDirty();

    manager.write('b', 'image', () => pointRows('b', 20));
    const updated = manager.layerData('image', 'b');
    expect(updated.pointRows).toBe(before.pointRows);
    expect(updated.pointDirty()).toEqual([{ startRow: 1, endRow: 2 }]);

    manager.remove('a');
    const remaining = manager.layerData('image', 'b');
    expect(remaining.pointRows.map(row => row.id)).toEqual(['b']);
    expect(remaining.pointIndex).toBe(0);
  });

  it('replaces geometry rows and moves drafts between sources', () => {
    const manager = createOverlayRows();
    manager.write('draft:d', undefined, () => pointRows('draft:d'));
    manager.write('draft:d', undefined, () => rectangleRows('draft:d'));
    const changed = manager.layerData(undefined, 'draft:d');
    expect(changed.pointRows).toHaveLength(0);
    expect(changed.polygonRows).toHaveLength(1);
    expect(changed.pathIndex).toBe(0);

    manager.write('draft:d', 'image', () => pointRows('draft:d'));
    expect(manager.layerData(undefined, 'draft:d').polygonRows).toHaveLength(0);
    expect(manager.layerData('image', 'draft:d').pointIndex).toBe(0);
    manager.remove('draft:d');
    expect(manager.layerData('image', 'draft:d').pointRows).toHaveLength(0);
  });

  it('clears only the requested source and its row identifiers', () => {
    const manager = createOverlayRows();
    manager.write('a', 'first', () => pointRows('a'));
    manager.write('b', 'second', () => pointRows('b'));
    manager.clearSource('first');

    expect(manager.layerData('first', 'a').pointRows).toHaveLength(0);
    expect(manager.layerData('second', 'b').pointIndex).toBe(0);
    manager.write('a', 'second', () => pointRows('a'));
    expect(manager.layerData('second', 'a').pointIndex).toBe(1);
  });
});
