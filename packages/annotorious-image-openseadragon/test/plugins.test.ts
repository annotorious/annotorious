// @vitest-environment jsdom
import type OpenSeadragon from 'openseadragon';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnyImageAnnotator, DrawingToolProps } from '@annotorious/core-image';
import { createOpenSeadragonAnnotator, type OpenSeadragonAnnotator } from '../src';

vi.mock('@deck.gl/core', async importOriginal => ({
  ...await importOriginal<typeof import('@deck.gl/core')>(),
  Deck: class {
    setProps = vi.fn();
    redraw = vi.fn();
    finalize = vi.fn();
  }
}));

vi.mock('openseadragon', () => ({
  default: {
    Point: class {
      constructor(public x = 0, public y = 0) {}
    }
  }
}));

vi.mock('../src/utils/viewer-utils', async importOriginal => ({
  ...await importOriginal<typeof import('../src/utils/viewer-utils')>(),
  getImageScreenLayout: () => ({ left: 0, top: 0, width: 100, height: 100, scale: 1 }),
  layoutToCSSTransform: () => ''
}));

const events = () => ({ addHandler: vi.fn(), removeHandler: vi.fn() });

const createViewer = () => {
  const element = document.createElement('div');
  const canvas = document.createElement('div');
  element.append(canvas);
  document.body.append(element);

  const image = {
    ...events(),
    getRotation: () => 0,
    getContentSize: () => ({ x: 100, y: 100 }),
    imageToViewportCoordinates: (point: OpenSeadragon.Point) => point,
    viewportToImageRectangle: (rect: OpenSeadragon.Rect) => rect
  };

  return {
    ...events(),
    element,
    canvas,
    container: element,
    isOpen: () => true,
    world: { ...events(), getItemCount: () => 1, getItemAt: () => image },
    viewport: {
      getBounds: () => ({ getBoundingBox: () => ({ x: 0, y: 0, width: 100, height: 100 }) }),
      getBoundsNoRotate: () => ({ width: 100 }),
      getFlip: () => false,
      getRotation: () => 0,
      getContainerSize: () => ({ x: 100, y: 100 }),
      getCenter: () => ({ x: 50, y: 50 })
    },
    setMouseNavEnabled: vi.fn()
  } as unknown as OpenSeadragon.Viewer;
}

let viewer: OpenSeadragon.Viewer;
let anno: OpenSeadragonAnnotator;
let tool: DrawingToolProps | undefined;

/** A tool that always works by dragging, whatever the annotator's drawing mode **/
const FreehandPlugin = (anno: AnyImageAnnotator) => ({
  destroy: anno.registerDrawingTool('freehand', props => {
    tool = props;
    return null;
  }, { drawingMode: 'drag' })
});

beforeEach(() => {
  viewer = createViewer();
  anno = createOpenSeadragonAnnotator(viewer, { drawingEnabled: true, drawingMode: 'click' });
  tool = undefined;
  flush();
});

afterEach(() => {
  anno.destroy();
  document.body.innerHTML = '';
});

describe('OpenSeadragon plugins', () => {

  it('mounts tools from plugins, and applies the drawing mode they enforce', () => {
    const plugin = anno.addPlugin(FreehandPlugin);

    expect(viewer.setMouseNavEnabled).not.toHaveBeenCalledWith(false);

    anno.setDrawingTool('freehand');
    flush();
    expect(tool?.drawingMode).toBe('drag');
    expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(false);

    plugin.destroy();
    flush();
    expect(anno.getDrawingTool()).toBe('rectangle');
    expect(anno.listDrawingTools()).toEqual(['point', 'polygon', 'rectangle']);
    expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);
  });

  it('mounts editors from plugins', () => {
    const { element } = viewer;

    anno.setDrawingEnabled(false);
    anno.setAnnotations([{
      id: 'a',
      bodies: [],
      target: {
        selector: {
          type: 'ELLIPSE',
          geometry: { cx: 10, cy: 10, rx: 5, ry: 5, bounds: { minX: 5, minY: 5, maxX: 15, maxY: 15 } }
        }
      }
    }]);
    anno.setSelected('a');
    flush();

    const unregister = anno.registerShapeEditor('ELLIPSE', () => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'ellipse-editor');
      return g;
    });
    flush();
    expect(element.querySelector('.ellipse-editor')).not.toBeNull();

    unregister();
    flush();
    expect(element.querySelector('.ellipse-editor')).toBeNull();
  });

  it('only affects the annotator the plugin was added to', () => {
    const other = createOpenSeadragonAnnotator(createViewer());
    anno.addPlugin(FreehandPlugin);

    expect(() => other.setDrawingTool('freehand')).toThrow('No drawing tool named "freehand"');
    other.destroy();
  });

  it('passes the full annotator to plugins, and destroys them with it', () => {
    const destroy = vi.fn();

    const ViewerPlugin = (anno: OpenSeadragonAnnotator) => ({ viewer: anno.viewer, destroy });

    expect(anno.addPlugin(ViewerPlugin).viewer).toBe(viewer);

    anno.destroy();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

});
