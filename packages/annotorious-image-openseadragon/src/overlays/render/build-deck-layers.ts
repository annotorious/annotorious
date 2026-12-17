import type { Layer } from '@deck.gl/core';
import { PathLayer, ScatterplotLayer, SolidPolygonLayer } from '@deck.gl/layers';
import type { Matrix4 } from '@math.gl/core';
import type { RenderRow, RenderStyle } from './deck-overlay-utils';
import type { DirtyRange } from './row-store';

const alwaysChanged = () => false;

const dataDiffFor = (readDirty: () => DirtyRange[]) => ({
  _dataDiff: ((newData: readonly unknown[], oldData?: readonly unknown[]) => {
    if (!oldData || newData !== oldData)
      return newData.length > 0 ? [{ startRow: 0, endRow: newData.length }] : [];
    return readDirty();
  }) as () => DirtyRange[]
});

export interface BuildDeckLayersOptions {

  source: string | undefined;

  polygonRows: readonly RenderRow[];

  pathRows: readonly RenderRow[];

  pointRows: readonly RenderRow[];

  modelMatrix: Matrix4;

  polygonIndex?: number | null;

  pathIndex?: number | null;

  pointIndex?: number | null;

  hoverStyle?: RenderStyle | undefined;

  polygonDirty: () => DirtyRange[];

  pathDirty: () => DirtyRange[];

  pointDirty: () => DirtyRange[];

}

export const buildDeckLayers = (opts: BuildDeckLayersOptions): Layer[] => {
  // Explicit sources are non-empty, so the empty suffix is reserved for the default image.
  const id = encodeURIComponent(opts.source ?? '');
  const layers: Layer[] = [];

  if (opts.polygonRows.length > 0) {
    layers.push(new SolidPolygonLayer<RenderRow>({
      id: `a9s-polygons-${id}`,
      data: opts.polygonRows,
      dataComparator: alwaysChanged,
      ...dataDiffFor(opts.polygonDirty),
      modelMatrix: opts.modelMatrix,
      pickable: false,
      filled: true,
      getPolygon: row => row.polygon!,
      getFillColor: row => row.style.fillColor,
      highlightedObjectIndex: opts.polygonIndex ?? null,
      highlightColor: opts.hoverStyle?.fillColor || [255, 255, 255, 255]
    }));
  }

  if (opts.pathRows.length > 0) {
    layers.push(new PathLayer<RenderRow>({
      id: `a9s-paths-${id}`,
      data: opts.pathRows,
      dataComparator: alwaysChanged,
      ...dataDiffFor(opts.pathDirty),
      modelMatrix: opts.modelMatrix,
      pickable: false,
      widthUnits: 'pixels',
      getPath: row => row.path!,
      getColor: row => row.style.lineColor,
      getWidth: row => row.style.lineWidth,
      highlightedObjectIndex: opts.pathIndex ?? null,
      highlightColor: opts.hoverStyle?.lineColor || [255, 255, 255, 255]
    }));
  }

  if (opts.pointRows.length > 0) {
    layers.push(new ScatterplotLayer<RenderRow>({
      id: `a9s-points-${id}`,
      data: opts.pointRows,
      dataComparator: alwaysChanged,
      ...dataDiffFor(opts.pointDirty),
      modelMatrix: opts.modelMatrix,
      pickable: false,
      stroked: true,
      filled: true,
      radiusUnits: 'pixels',
      radiusMinPixels: 4,
      getPosition: row => {
        if (row.selector.type !== 'POINT') return [0, 0];
        return [row.selector.geometry.x, row.selector.geometry.y];
      },
      getRadius: 4,
      getFillColor: row => row.style.fillColor,
      getLineColor: row => row.style.lineColor,
      getLineWidth: row => row.style.lineWidth,
      lineWidthUnits: 'pixels',
      highlightedObjectIndex: opts.pointIndex ?? null,
      highlightColor: opts.hoverStyle?.fillColor || [255, 255, 255, 255]
    }));
  }

  return layers;
}
