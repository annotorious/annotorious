import { afterEach, describe, expect, it, vi } from 'vitest';
import { flush, onCleanup } from 'solid-js';
import { createImageAnnotator, type AnyImageAnnotator, type DrawingToolProps, type EditorImplementationProps } from '../src';
import { ALL_SHAPES, annotation, rect, setup, teardown } from './fixtures';

afterEach(teardown);

const group = (className: string) => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('class', className);
  return g;
}

/** A plugin that adds a tool and an editor, and works with any image annotator **/
const EllipsePlugin = (anno: AnyImageAnnotator, opts: { drawingMode?: 'click' | 'drag' } = {}) => {
  const unregister = [
    anno.registerDrawingTool('ellipse', (props: DrawingToolProps) => group(`ellipse-tool ${props.drawingMode}`), opts),
    anno.registerShapeEditor('ELLIPSE', (_: EditorImplementationProps) => group('ellipse-editor'))
  ];

  return { destroy: () => unregister.forEach(fn => fn()) };
}

const ellipse = ALL_SHAPES.find(a => a.id === 'ellipse')!;

describe('plugins', () => {

  it('adds and removes tools and editors', () => {
    const { anno, svg, shape } = setup();

    anno.setAnnotations([ellipse]);
    anno.setSelected('ellipse');
    flush();
    expect(shape('ellipse')).not.toBeNull();

    // Also applies to an existing selection
    const plugin = anno.addPlugin(EllipsePlugin, { drawingMode: 'click' });
    flush();
    expect(svg.querySelector('.ellipse-editor')).not.toBeNull();
    expect(shape('ellipse')).toBeNull();

    anno.cancelSelected();
    anno.setDrawingTool('ellipse');
    flush();
    expect(anno.listDrawingTools()).toContain('ellipse');
    expect(svg.querySelector('.ellipse-tool.click')).not.toBeNull();

    plugin.destroy();
    flush();
    expect(anno.listDrawingTools()).toEqual(['point', 'polygon', 'rectangle']);
    expect(anno.getDrawingTool()).toBe('rectangle');
    expect(svg.querySelector('.ellipse-tool')).toBeNull();
    expect(svg.querySelector('.a9s-rubberband')).not.toBeNull();

    anno.setSelected('ellipse');
    flush();
    expect(svg.querySelector('.ellipse-editor')).toBeNull();
  });

  it('only affects the annotator it was added to', () => {
    const { anno } = setup();

    const img = document.createElement('img');
    document.body.append(img);
    const other = createImageAnnotator(img);

    anno.addPlugin(EllipsePlugin);
    expect(() => other.setDrawingTool('ellipse')).toThrow('No drawing tool named "ellipse"');

    other.destroy();
  });

  it('can replace a built-in editor, and restore it', () => {
    const { anno, svg, editors } = setup();

    anno.setAnnotations([annotation('a', rect(100, 100, 200, 100))]);
    anno.setSelected('a');
    flush();
    expect(editors()).toHaveLength(1);

    const unregister = anno.registerShapeEditor('RECTANGLE', () => group('my-editor'));
    flush();
    expect(editors()).toHaveLength(0);
    expect(svg.querySelector('.my-editor')).not.toBeNull();

    unregister();
    flush();
    expect(editors()).toHaveLength(1);
    expect(svg.querySelector('.my-editor')).toBeNull();
  });

  it('does not interrupt a drawing when a plugin is added', () => {
    const { anno, pointer } = setup();

    pointer('pointerdown', [100, 100]);
    pointer('pointermove', [150, 150], { buttons: 1 });

    anno.addPlugin(EllipsePlugin);
    flush();

    pointer('pointermove', [200, 200], { buttons: 1 });
    pointer('pointerup', [200, 200]);

    expect(anno.getAnnotations()).toHaveLength(1);
  });

  it('cancels the drawing when the current tool is removed', () => {
    const { anno } = setup();
    const onCleanupTool = vi.fn();
    let tool!: DrawingToolProps;

    const unregister = anno.registerDrawingTool('custom', props => {
      tool = props;
      onCleanup(onCleanupTool);
      return null;
    });

    anno.setDrawingTool('custom');
    flush();
    tool.onStart(rect(0, 0, 10, 10));
    expect(anno.store.getDrafts()).toHaveLength(1);

    unregister();
    flush();
    expect(anno.store.getDrafts()).toHaveLength(0);
    expect(onCleanupTool).toHaveBeenCalledTimes(1);
  });

  it('destroys plugins with the annotator, while the annotator still works', () => {
    const { anno } = setup();

    anno.setAnnotations([ellipse]);

    const destroy = vi.fn();
    anno.addPlugin(anno => ({ destroy: () => destroy(anno.element.isConnected, anno.getAnnotations().length) }));

    anno.destroy();
    anno.destroy();

    expect(destroy).toHaveBeenCalledExactlyOnceWith(true, 1);
  });

});
