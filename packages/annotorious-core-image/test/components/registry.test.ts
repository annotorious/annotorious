import { describe, expect, it, vi } from 'vitest';
import { createEditorRegistry, createRegistry, createToolRegistry } from '../../src/components';
import type { RuntimeImageAnnotation, Shape } from '../../src/model';

const create = () => createRegistry<string, { value: number }>([['a', { value: 1 }]]);

describe('registry', () => {

  it('registers and removes entries', () => {
    const registry = create();
    const onChange = vi.fn();
    const unsubscribe = registry.subscribe(onChange);

    const unregister = registry.register('b', { value: 2 });
    expect(registry.get('b')).toEqual({ value: 2 });
    expect(registry.keys()).toEqual(['a', 'b']);
    expect(onChange).toHaveBeenCalledTimes(1);

    unregister();
    unregister();
    expect(registry.get('b')).toBeUndefined();
    expect(registry.keys()).toEqual(['a']);
    expect(onChange).toHaveBeenCalledTimes(2);

    unsubscribe();
    registry.register('b', { value: 2 });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('restores the previous entry, regardless of the order of removal', () => {
    const registry = create();

    const removeFirst = registry.register('a', { value: 2 });
    const removeSecond = registry.register('a', { value: 3 });
    expect(registry.get('a')).toEqual({ value: 3 });

    removeFirst();
    expect(registry.get('a')).toEqual({ value: 3 });

    removeSecond();
    expect(registry.get('a')).toEqual({ value: 1 });
  });

  it('tells subscribers what was registered or removed', () => {
    const registry = create();
    const onChange = vi.fn();
    registry.subscribe(onChange);

    const unregister = registry.register('b', { value: 2 });
    const entry = registry.get('b');
    expect(onChange.mock.lastCall![0].added).toBe(entry);

    unregister();
    expect(onChange.mock.lastCall![0].removed).toBe(entry);
  });

  it('does not share tools between registries', () => {
    const one = createToolRegistry();
    const two = createToolRegistry();

    one.register('custom', { component: () => null });

    expect(one.keys()).toContain('custom');
    expect(two.keys()).toEqual(['point', 'polygon', 'rectangle']);
  });

});

describe('editor registry', () => {

  const annotation = (selector: Shape): RuntimeImageAnnotation => ({
    id: 'a', bodies: [{ id: 'b', annotationId: 'a', purpose: 'tagging' }], target: { annotationId: 'a', selector }
  });

  const polyline = (length: number) => annotation({
    type: 'POLYLINE',
    geometry: {
      points: Array.from({ length }, (_, i) => ({ type: 'CORNER', point: [i, i] })),
      bounds: { minX: 0, minY: 0, maxX: length - 1, maxY: length - 1 }
    }
  });

  const point = annotation({
    type: 'POINT',
    geometry: { x: 0, y: 0, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } }
  });

  const isLine = ({ target: { selector } }: RuntimeImageAnnotation) =>
    selector.type === 'POLYLINE' && selector.geometry.points.length === 2;

  const PathEditor = () => null;
  const LineEditor = () => null;

  it('prefers a function that was registered after a type', () => {
    const registry = createEditorRegistry();
    expect(registry.get(polyline(2))).toBeUndefined();

    registry.register('POLYLINE', { component: PathEditor });
    const removeLine = registry.register(isLine, { component: LineEditor });

    expect(registry.get(polyline(2))?.component).toBe(LineEditor);
    expect(registry.get(polyline(3))?.component).toBe(PathEditor);

    removeLine();
    expect(registry.get(polyline(2))?.component).toBe(PathEditor);
  });

  it('prefers a type that was registered after a function', () => {
    const registry = createEditorRegistry();

    registry.register(isLine, { component: LineEditor });
    const removePath = registry.register('POLYLINE', { component: PathEditor });

    expect(registry.get(polyline(2))?.component).toBe(PathEditor);

    removePath();
    expect(registry.get(polyline(2))?.component).toBe(LineEditor);
    expect(registry.get(polyline(3))).toBeUndefined();
  });

  it('prefers functions over the built-in editors, and restores those on removal', () => {
    const registry = createEditorRegistry();
    const builtIn = registry.get(point);
    expect(builtIn).toBeDefined();

    const remove = registry.register(() => true, { component: LineEditor, opts: { color: 'red' } });
    expect(registry.get(point)).toEqual({ component: LineEditor, opts: { color: 'red' } });

    remove();
    expect(registry.get(point)).toBe(builtIn);
  });

  it('passes the whole annotation to the function', () => {
    const registry = createEditorRegistry();
    const match = vi.fn(({ bodies }: RuntimeImageAnnotation) => bodies.some(b => b.purpose === 'tagging'));

    registry.register(match, { component: LineEditor });

    expect(registry.get(point)?.component).toBe(LineEditor);
    expect(match).toHaveBeenCalledWith(point);
  });

});
