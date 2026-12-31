// @vitest-environment jsdom
import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEditorRegistry, EditorMount, type Transform } from '../../../src/components';
import type { MultiPolygon, Polygon, RuntimeImageAnnotation, Shape } from '../../../src/model';

// jsdom looks like a touch device, which has no midpoints or corner selection
vi.mock('../../../src/components/utils/device-utils', () => ({ isTouch: false }));

const ClientTransform: Transform = {
  toImageCoordinates: evt => [evt.clientX, evt.clientY]
};

const polygon: Polygon = {
  type: 'POLYGON',
  geometry: {
    points: [[0, 0], [100, 0], [100, 100], [0, 100]],
    bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 }
  }
};

// A square with a square hole, and a separate triangle
const multiPolygon: MultiPolygon = {
  type: 'MULTIPOLYGON',
  geometry: {
    polygons: [{
      rings: [
        { points: [[0, 0], [100, 0], [100, 100], [0, 100]] },
        { points: [[30, 30], [70, 30], [70, 70], [30, 70]] }
      ],
      bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 }
    }, {
      rings: [{ points: [[200, 0], [300, 0], [300, 100]] }],
      bounds: { minX: 200, minY: 0, maxX: 300, maxY: 100 }
    }],
    bounds: { minX: 0, minY: 0, maxX: 300, maxY: 100 }
  }
};

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
});

const setup = <T extends Shape>(initial: T) => {
  const initialAnnotation: RuntimeImageAnnotation = {
    id: 'a', bodies: [], target: { annotationId: 'a', selector: initial }
  };

  const [annotation, setAnnotation] = createSignal(initialAnnotation);

  const editor = createEditorRegistry().get(initialAnnotation)!;

  dispose = render(() => (
    <svg tabindex={0}>
      <EditorMount
        editor={editor}
        annotation={annotation()}
        transform={ClientTransform}
        viewportScale={1}
        onChange={target => setAnnotation(a => ({ ...a, target }))} />
    </svg>
  ), document.body);

  flush();

  const svg = document.querySelector('svg')!;

  const pointer = (type: string, target: Element, [clientX, clientY]: [number, number], init: PointerEventInit = {}) => {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, clientX, clientY, ...init }));
    flush();
  }

  const drag = (target: Element, from: [number, number], to: [number, number]) => {
    pointer('pointerdown', target, from);
    // Midpoints hand the pointer over to the editor
    const captured = target.isConnected ? target : svg.querySelector('.a9s-editor')!;
    pointer('pointermove', captured, to);
    pointer('pointerup', captured, to);
  }

  const corners = () => [...svg.querySelectorAll('.a9s-corner-handle .a9s-handle-buffer')];

  /** Selects the corners with the given indices **/
  const select = (...indices: number[]) => indices.forEach(idx => {
    pointer('pointerdown', corners()[idx]!, [0, 0]);
    pointer('pointerup', corners()[idx]!, [0, 0], { shiftKey: true });
  });

  const pressDelete = () => {
    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    flush();
  }

  return {
    corners, drag, pointer, pressDelete, select, svg,
    geometry: () => (annotation().target.selector as T).geometry as T['geometry']
  };
}

describe('polygon editor', () => {
  it('moves the shape, and single corners', () => {
    const { corners, drag, geometry, svg } = setup(polygon);

    drag(svg.querySelector('.a9s-shape-handle')!, [50, 50], [60, 70]);
    expect(geometry()).toEqual({
      points: [[10, 20], [110, 20], [110, 120], [10, 120]],
      bounds: { minX: 10, minY: 20, maxX: 110, maxY: 120 }
    });

    drag(corners()[2]!, [110, 120], [150, 160]);
    expect(geometry()).toEqual({
      points: [[10, 20], [110, 20], [150, 160], [10, 120]],
      bounds: { minX: 10, minY: 20, maxX: 150, maxY: 160 }
    });
  });

  it('adds a corner, and keeps dragging it', () => {
    const { drag, geometry, pointer, svg } = setup(polygon);

    pointer('pointermove', svg, [50, 2]);
    drag(svg.querySelector('.a9s-polygon-midpoint-buffer')!, [50, 0], [50, -20]);

    expect(geometry().points).toEqual([[0, 0], [50, -20], [100, 0], [100, 100], [0, 100]]);
  });

  it('deletes corners, but keeps at least three', () => {
    const { geometry, pressDelete, select } = setup(polygon);

    select(0);
    pressDelete();
    expect(geometry().points).toEqual([[100, 0], [100, 100], [0, 100]]);

    select(0);
    pressDelete();
    expect(geometry().points).toHaveLength(3);
  });
});

describe('multipolygon editor', () => {
  it('moves all polygons, including holes', () => {
    const { drag, geometry, svg } = setup(multiPolygon);

    drag(svg.querySelector('.a9s-shape-handle')!, [10, 10], [15, 20]);

    const { polygons, bounds } = geometry();
    expect(polygons[0]!.rings[1]!.points).toEqual([[35, 40], [75, 40], [75, 80], [35, 80]]);
    expect(polygons[1]).toEqual({
      rings: [{ points: [[205, 10], [305, 10], [305, 110]] }],
      bounds: { minX: 205, minY: 10, maxX: 305, maxY: 110 }
    });
    expect(bounds).toEqual({ minX: 5, minY: 10, maxX: 305, maxY: 110 });
  });

  it('moves single corners', () => {
    const { corners, drag, geometry } = setup(multiPolygon);
    expect(corners()).toHaveLength(11);

    // First corner of the hole
    drag(corners()[4]!, [30, 30], [20, 25]);
    expect(geometry().polygons[0]!.rings[1]!.points).toEqual([[20, 25], [70, 30], [70, 70], [30, 70]]);
    expect(geometry().polygons[0]!.rings[0]).toEqual(multiPolygon.geometry.polygons[0]!.rings[0]);
    expect(geometry().polygons[1]).toEqual(multiPolygon.geometry.polygons[1]);

    // Last corner of the triangle
    drag(corners()[10]!, [300, 100], [320, 140]);
    expect(geometry().polygons[1]!.bounds).toEqual({ minX: 200, minY: 0, maxX: 320, maxY: 140 });
    expect(geometry().bounds).toEqual({ minX: 0, minY: 0, maxX: 320, maxY: 140 });
  });

  it('moves selected corners together, across rings', () => {
    const { corners, drag, geometry, select } = setup(multiPolygon);

    select(0, 4);
    drag(corners()[4]!, [30, 30], [35, 40]);

    const [outer, hole] = geometry().polygons[0]!.rings;
    expect(outer!.points[0]).toEqual([5, 10]);
    expect(hole!.points[0]).toEqual([35, 40]);
    expect(hole!.points[1]).toEqual([70, 30]);
  });

  it('adds a corner on the closing edge of a hole', () => {
    const { drag, geometry, pointer, svg } = setup(multiPolygon);

    pointer('pointermove', svg, [31, 50]);
    drag(svg.querySelector('.a9s-polygon-midpoint-buffer')!, [30, 50], [20, 50]);

    expect(geometry().polygons[0]!.rings[1]!.points).toEqual([[30, 30], [70, 30], [70, 70], [30, 70], [20, 50]]);
    expect(geometry().polygons[0]!.rings[0]!.points).toHaveLength(4);
  });

  it('deletes corners, but keeps at least three per ring', () => {
    const { geometry, pressDelete, select } = setup(multiPolygon);

    // One corner of the hole, and one of the triangle
    select(4, 8);
    pressDelete();

    expect(geometry().polygons[0]!.rings[1]!.points).toEqual([[70, 30], [70, 70], [30, 70]]);
    expect(geometry().polygons[1]!.rings[0]!.points).toHaveLength(3);
  });
});
