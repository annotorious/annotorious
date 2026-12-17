import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBaseAnnotator, type FormatAdapter, type RuntimeAnnotation} from '../../src/model';
import { createAnnotationStore, createAnnotationStateStore, createUndoStack } from '../../src/state';
import type { AnnotationStore, AnnotationStateStore, UndoStack } from '../../src/state';

const buildAnnotation = (id: string, properties?: Record<string, unknown>): RuntimeAnnotation => ({
  id,
  target: { selector: {}, annotationId: id },
  bodies: [],
  ...(properties ? { properties } : {})
});

const createHarness = () => {
  const store = createAnnotationStore<RuntimeAnnotation>();
  const state = createAnnotationStateStore<RuntimeAnnotation>(store);
  const undoStack = createUndoStack<RuntimeAnnotation>(store);

  const annotator = createBaseAnnotator(store, state.selection, undoStack);

  return {
    annotator,
    cleanup: () => {
      state.destroy();
      undoStack.destroy();
    },
    store,
    undoStack
  };
}

const assertNoAdapterRequiresMatchingTypes = (
  store: AnnotationStore<RuntimeAnnotation>,
  state: AnnotationStateStore<RuntimeAnnotation, { id: string }>,
  undoStack: UndoStack<RuntimeAnnotation>
) => {
  // @ts-expect-error an adapter is required for external types
  createBaseAnnotator(store, state, undoStack);
};

void assertNoAdapterRequiresMatchingTypes;

afterEach(() => vi.unstubAllGlobals());

describe('base annotator', () => {
  it('requires complete annotations when adding without an adapter', () => {
    const { annotator, cleanup, store } = createHarness();

    annotator.addAnnotation(buildAnnotation('annotation-1'));

    expect(store.getAnnotation('annotation-1')).toEqual(buildAnnotation('annotation-1'));

    if (false) {
      // @ts-expect-error A complete annotation, including its target and bodies, is required.
      annotator.addAnnotation({ id: 'incomplete' });
    }

    cleanup();
  });

  it('exposes distinct replace and upsert operations', () => {
    const { annotator, cleanup, store } = createHarness();

    annotator.setAnnotations([buildAnnotation('annotation-1')]);
    annotator.setAnnotations([buildAnnotation('annotation-2')], false);

    expect(store.getAnnotations().map(annotation => annotation.id)).toEqual([
      'annotation-1',
      'annotation-2'
    ]);

    annotator.setAnnotations([
      buildAnnotation('annotation-2', { updated: true })
    ]);

    expect(store.getAnnotations()).toEqual([
      buildAnnotation('annotation-2', { updated: true })
    ]);

    cleanup();
  });

  it('removes annotations by ID and returns the removed annotation', () => {
    const { annotator, cleanup, store } = createHarness();
    const annotation = buildAnnotation('annotation-1');
    annotator.addAnnotation(annotation);

    expect(annotator.removeAnnotation(annotation.id)).toEqual(annotation);
    expect(annotator.removeAnnotation(annotation.id)).toBeUndefined();
    expect(store.getAnnotation(annotation.id)).toBeUndefined();

    cleanup();
  });

  it('returns the previous annotation when updating', () => {
    const { annotator, cleanup, store } = createHarness();
    annotator.addAnnotation(buildAnnotation('annotation-1'));
    const updated = buildAnnotation('annotation-1', { updated: true });

    expect(annotator.updateAnnotation(updated)).toEqual(buildAnnotation('annotation-1'));
    expect(store.getAnnotation('annotation-1')).toEqual(updated);
    expect(() => annotator.updateAnnotation(buildAnnotation('missing')))
      .toThrow('Cannot update annotation missing - does not exist');

    cleanup();
  });

  it('loads annotations by replacing the current set', async () => {
    const { annotator, cleanup, store } = createHarness();
    annotator.addAnnotation(buildAnnotation('existing'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([
      buildAnnotation('loaded')
    ]))));

    await expect(annotator.loadAnnotations('/annotations')).resolves.toEqual([
      buildAnnotation('loaded')
    ]);
    expect(store.getAnnotations()).toEqual([buildAnnotation('loaded')]);

    cleanup();
  });

  it('upserts loaded annotations when replace is false', async () => {
    const { annotator, cleanup, store } = createHarness();
    annotator.setAnnotations([buildAnnotation('existing'), buildAnnotation('updated')]);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([
      buildAnnotation('updated', { changed: true }),
      buildAnnotation('loaded')
    ]))));

    await annotator.loadAnnotations('/annotations', false);
    expect(store.getAnnotations()).toEqual([
      buildAnnotation('existing'),
      buildAnnotation('updated', { changed: true }),
      buildAnnotation('loaded')
    ]);
    cleanup();
  });

  it('rejects failed annotation requests', async () => {
    const { annotator, cleanup } = createHarness();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, {
      status: 503,
      statusText: 'Unavailable'
    })));

    await expect(annotator.loadAnnotations('/annotations'))
      .rejects.toThrow('Failed to load annotations from /annotations: 503 Unavailable');

    cleanup();
  });

  it('converts external annotations through the adapter', () => {
    type ExternalAnnotation = { key: string, text?: string };
    const store = createAnnotationStore<RuntimeAnnotation>();

    const adapter: FormatAdapter<RuntimeAnnotation, ExternalAnnotation> = {
      parse: external => external.key ? {
        parsed: buildAnnotation(
          external.key,
          external.text === undefined ? undefined : { text: external.text }
        )
      } : { error: new Error('Missing annotation key') },
      serialize: annotation => {
        const text = annotation.properties?.text;
        return {
          key: annotation.id,
          ...(typeof text === 'string' ? { text } : {})
        };
      }
    };

    const state = createAnnotationStateStore<RuntimeAnnotation, ExternalAnnotation>(store);
    const undoStack = createUndoStack(store);

    const annotator = createBaseAnnotator(store, state.selection, undoStack, adapter);

    annotator.addAnnotation({ key: 'annotation-1', text: 'hello' });

    expect(store.getAnnotation('annotation-1')).toEqual(
      buildAnnotation('annotation-1', { text: 'hello' })
    );
    expect(annotator.getAnnotationById('annotation-1')).toEqual({
      key: 'annotation-1',
      text: 'hello'
    });
    expect(annotator.updateAnnotation({ key: 'annotation-1', text: 'updated' }))
      .toEqual({ key: 'annotation-1', text: 'hello' });
    expect(annotator.getAnnotationById('annotation-1'))
      .toEqual({ key: 'annotation-1', text: 'updated' });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => annotator.updateAnnotation({ key: '' }))
      .toThrow('Cannot update annotation: failed to parse input');
    expect(logError).toHaveBeenCalledOnce();
    expect(annotator.getAnnotationById('annotation-1'))
      .toEqual({ key: 'annotation-1', text: 'updated' });
    logError.mockRestore();

    state.destroy();
    undoStack.destroy();
  });
});
