import { createRoot, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnnotationStateStore, type RuntimeDraftAnnotation } from '@annotorious/core';
import { createEditorRegistry, createImageAnnotationStore, type RuntimeImageAnnotation, type Shape } from '@annotorious/core-image';
import { createActiveEditors } from '../../src/primitives/create-active-editors';

const point: Shape = {
  type: 'POINT',
  geometry: { x: 10, y: 10, bounds: { minX: 10, minY: 10, maxX: 10, maxY: 10 } }
};

const ellipse: Shape = {
  type: 'ELLIPSE',
  geometry: { cx: 10, cy: 10, rx: 5, ry: 5, bounds: { minX: 5, minY: 5, maxX: 15, maxY: 15 } }
};

describe('image editor selection', () => {
  it('tracks editable selections with registered editors as shapes and selection change', () => {
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeImageAnnotation, RuntimeImageAnnotation>(store);
    const annotation: RuntimeImageAnnotation = {
      id: 'a', bodies: [], target: { annotationId: 'a', source: 'image', selector: point }
    };
    store.addAnnotation(annotation);

    createRoot(dispose => {
      const editors = createActiveEditors(store, state, createEditorRegistry());

      flush();
      state.selection.setSelected('a', false);
      flush();
      expect(editors()).toHaveLength(0);

      state.selection.setSelected('a', true);
      flush();
      expect(editors().map(item => item.annotation.id)).toEqual(['a']);

      store.updateTarget({ ...annotation.target, selector: ellipse });
      flush();
      expect(editors()).toHaveLength(0);

      store.updateTarget({ ...annotation.target, selector: point });
      flush();
      expect(editors().map(item => item.annotation.id)).toEqual(['a']);

      state.selection.clear();
      flush();
      expect(editors()).toHaveLength(0);
      dispose();
    });
    state.destroy();
  });
});

describe('match functions', () => {
  const polyline = (length: number): Shape => ({
    type: 'POLYLINE',
    geometry: {
      points: Array.from({ length }, (_, i) => ({ type: 'CORNER', point: [i, i] })),
      bounds: { minX: 0, minY: 0, maxX: length - 1, maxY: length - 1 }
    }
  });

  const isLine = ({ target: { selector } }: RuntimeImageAnnotation) =>
    selector.type === 'POLYLINE' && selector.geometry.points.length === 2;

  const PathEditor = () => null;
  const LineEditor = () => null;
  const OtherEditor = () => null;

  let teardown: (() => void) | undefined;

  afterEach(() => {
    teardown?.();
    teardown = undefined;
  });

  const setup = (initial: Shape) => {
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeImageAnnotation, RuntimeImageAnnotation>(store);
    const registry = createEditorRegistry();

    ['a', 'b'].forEach(id =>
      store.addAnnotation({ id, bodies: [], target: { annotationId: id, selector: initial } }));

    const { editors, dispose } = createRoot(dispose => ({
      dispose, editors: createActiveEditors(store, state, registry)
    }));

    teardown = () => {
      dispose();
      state.destroy();
    }

    const select = (...ids: string[]) => {
      state.selection.setSelected(ids, true);
      flush();
    }

    const edit = (selector: Shape, id = 'a') => {
      store.updateTarget({ annotationId: id, selector });
      flush();
    }

    /** The current editor components **/
    const components = () => {
      flush();
      return editors().map(({ editor }) => editor.component);
    }

    return { components, edit, editors, registry, select, state, store };
  }

  const setupLine = (initial = polyline(2)) => {
    const t = setup(initial);
    const removePath = t.registry.register('POLYLINE', { component: PathEditor });
    const removeLine = t.registry.register(isLine, { component: LineEditor });
    return { ...t, removeLine, removePath };
  }

  it('keeps the editor when an edit changes the match, until the annotation is selected again', () => {
    const { components, edit, editors, select, state } = setupLine();

    select('a');
    expect(components()).toEqual([LineEditor]);
    const { editor } = editors()[0]!;

    edit(polyline(3));
    // Mounted editors are keyed by identity
    expect(editors()[0]!.editor).toBe(editor);
    expect(editors()[0]!.annotation.target.selector).toEqual(polyline(3));

    // Selecting again without deselecting changes nothing
    select('a');
    expect(components()).toEqual([LineEditor]);
    select('a', 'b');
    expect(components()).toEqual([LineEditor, LineEditor]);

    // No flush in between
    state.selection.clear();
    state.selection.setSelected('a', true);
    expect(components()).toEqual([PathEditor]);

    edit(polyline(2));
    expect(components()).toEqual([PathEditor]);
  });

  it('keeps the editor if no other one matches after the edit', () => {
    const { components, edit, registry, select } = setup(polyline(2));
    registry.register(isLine, { component: LineEditor });

    select('a');
    edit(polyline(3));
    expect(components()).toEqual([LineEditor]);

    select('b');
    expect(components()).toEqual([LineEditor]);

    select('a');
    expect(components()).toEqual([]);
  });

  it('keeps the editor that matched on selection, even if the edit follows immediately', () => {
    const { components, select, state, store } = setupLine();
    select();

    state.selection.setSelected('a', true);
    store.updateTarget({ annotationId: 'a', selector: polyline(3) });
    expect(components()).toEqual([LineEditor]);
  });

  it('looks up the editor again if the shape type changes', () => {
    const { components, edit, select } = setupLine();

    select('a');
    expect(components()).toEqual([LineEditor]);

    edit(ellipse);
    expect(components()).toEqual([]);

    edit(polyline(3));
    expect(components()).toEqual([PathEditor]);
  });

  it('uses new editors that match the selected annotation', () => {
    const { components, registry, select } = setup(polyline(2));

    select('a');
    expect(components()).toEqual([]);

    const removePath = registry.register('POLYLINE', { component: PathEditor });
    expect(components()).toEqual([PathEditor]);

    const removeLine = registry.register(isLine, { component: LineEditor });
    expect(components()).toEqual([LineEditor]);

    removeLine();
    expect(components()).toEqual([PathEditor]);

    removePath();
    expect(components()).toEqual([]);
  });

  it('is not affected when unrelated editors are registered or removed', () => {
    const { components, edit, registry, removeLine, removePath, select } = setupLine();

    select('a');
    edit(polyline(3));

    const removeOther = registry.register('ELLIPSE', { component: OtherEditor });
    expect(components()).toEqual([LineEditor]);

    removeOther();
    expect(components()).toEqual([LineEditor]);

    // Path would match now, but isn't in use
    removePath();
    expect(components()).toEqual([LineEditor]);

    removeLine();
    expect(components()).toEqual([]);
  });

  it('stops tracking when disposed', () => {
    const { registry, select, store } = setupLine();
    select('a');

    teardown!();
    teardown = undefined;

    const getAnnotation = vi.spyOn(store, 'getAnnotation');
    registry.register('POLYLINE', { component: OtherEditor });
    store.updateTarget({ annotationId: 'a', selector: polyline(3) });
    expect(getAnnotation).not.toHaveBeenCalled();
  });
});
