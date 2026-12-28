import { describe, expect, it } from 'vitest';
import { createRoot, flush } from 'solid-js';
import { createAnnotations } from '../../src/primitives';
import { createImageAnnotationStore } from '../../src/state';
import type { Rectangle } from '../../src/model';

const rectangle = (x = 0): Rectangle => ({
  type: 'RECTANGLE',
  geometry: {
    x, y: 0, w: 10, h: 10,
    bounds: { minX: x, minY: 0, maxX: x + 10, maxY: 10 }
  }
});

const annotation = (id: string, x = 0) =>
  ({ id, bodies: [], target: { annotationId: id, selector: rectangle(x) } });

const draft = (draftId: string, x = 0) =>
  ({ draftId, bodies: [], target: { selector: rectangle(x) } });

const setup = () => {
  const store = createImageAnnotationStore();
  return createRoot(dispose =>
    ({ store, dispose, ...createAnnotations(store) }));
};

const draftIds = (list: { draftId: string }[]) => list.map(d => d.draftId);

describe('createAnnotations', () => {
  it('follows drafts and promotion', () => {
    const { store, drafts, annotations, dispose } = setup();

    store.startDraft(draft('a'));
    flush();

    store.startDraft(draft('b', 100));
    flush();

    expect(draftIds(drafts())).toEqual(['a', 'b']);
    store.promoteDraft('a', annotation('a'));
    flush();

    expect(draftIds(drafts())).toEqual(['b']);
    expect(annotations()).toHaveLength(1);

    dispose();
  });

  it('updates annotations and drafts independently', () => {
    const { store, drafts, annotations, dispose } = setup();

    store.addAnnotation(annotation('a'));
    flush();

    const annotationsBefore = annotations();
    store.startDraft(draft('b'));
    flush();
    expect(draftIds(drafts())).toEqual(['b']);
    expect(annotations()).toBe(annotationsBefore);

    const draftsBefore = drafts();
    store.addAnnotation(annotation('c'));
    flush();
    expect(annotations()).toHaveLength(2);
    expect(drafts()).toBe(draftsBefore);

    dispose();
  });

  it('stops listening on dispose', () => {
    const { store, annotations, dispose } = setup();

    dispose();
    store.addAnnotation(annotation('a'));
    flush();
    expect(annotations()).toEqual([]);
  });
});