import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Annotation } from '../../src/model';
import { createBody, diffAnnotations } from '../../src/utils';

const makeAnnotation = (overrides: Partial<Annotation> = {}): Annotation => ({
  id: 'annotation-1',
  target: { selector: { x: 1, y: 2 } },
  bodies: [],
  ...overrides
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createBody', () => {
  it('creates a runtime body for an annotation id with generated and optional fields', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'body-1' });

    const body = createBody(
      'annotation-1',
      { type: 'TextualBody', purpose: 'commenting', value: 'A note' },
      { created: '2026-01-02T03:04:05.000Z' }
    );

    expect(body).toEqual({
      id: 'body-1',
      annotationId: 'annotation-1',
      created: '2026-01-02T03:04:05.000Z',
      type: 'TextualBody',
      purpose: 'commenting',
      value: 'A note'
    });
  });

  it('uses the annotation id and creator from the supplied options', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'body-2' });
    const creator = { id: 'user-1', name: 'Example' };
    const annotation = makeAnnotation();

    const body = createBody(annotation, { value: 'A note' }, { creator });

    expect(body.annotationId).toBe(annotation.id);
    expect(body.creator).toBe(creator);
    expect(body.id).toBe('body-2');
    expect(body.created).toEqual(expect.any(String));
  });
});

describe('diffAnnotations', () => {
  it('reports body and target changes while ignoring unchanged bodies', () => {
    const oldBody = { id: 'body-1', value: 'before' };
    const removedBody = { id: 'body-2', value: 'removed' };
    const changedBody = { id: 'body-3', value: 'old' };
    const oldValue = makeAnnotation({
      bodies: [oldBody, removedBody, changedBody]
    });
    const newChangedBody = { ...changedBody, value: 'new' };
    const newValue = makeAnnotation({
      target: { selector: { x: 2, y: 2, region: { type: 'rect' } } },
      bodies: [
        { id: 'body-1', value: 'before' },
        { ...newChangedBody },
        { id: 'body-4', value: 'added' }
      ]
    });

    const diff = diffAnnotations(oldValue, newValue);

    expect(diff.bodiesCreated).toEqual([{ id: 'body-4', value: 'added' }]);
    expect(diff.bodiesDeleted).toEqual([removedBody]);
    expect(diff.bodiesUpdated).toEqual([{
      oldBody: changedBody,
      newBody: newChangedBody
    }]);
    expect(diff.targetUpdated).toEqual({
      oldTarget: oldValue.target,
      newTarget: newValue.target
    });
  });

  it('leaves optional change details undefined for an unchanged annotation', () => {
    const oldValue = makeAnnotation({
      target: { selector: { x: 1, y: 2, bounds: { width: 10, height: 20 } } },
      bodies: [{ id: 'body-1', value: 'same' }]
    });
    const newValue = makeAnnotation({
      target: { selector: { x: 1, y: 2, bounds: { width: 10, height: 20 } } },
      bodies: [{ id: 'body-1', value: 'same' }]
    });

    const diff = diffAnnotations(oldValue, newValue);

    expect(diff.bodiesCreated).toBeUndefined();
    expect(diff.bodiesDeleted).toBeUndefined();
    expect(diff.bodiesUpdated).toBeUndefined();
    expect(diff.targetUpdated).toBeUndefined();
  });
});
