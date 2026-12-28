import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Annotation } from '../../src/model';
import { applyModified, createBody, diffAnnotations } from '../../src/utils';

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

describe('applyModified', () => {
  const TEN_MINUTES = 10 * 60 * 1000;

  const alice = { id: 'alice' };
  const bob = { id: 'bob' };

  const created = new Date('2026-12-23T10:00:00.000Z');

  const target = {
    annotationId: 'a',
    selector: { type: 'POINT' },
    creator: alice,
    created: created.toISOString()
  };

  const after = (ms: number) => new Date(created.getTime() + ms);

  it('ignores edits by the creator within 10 minutes after creation', () => {
    expect(applyModified(target, alice, after(TEN_MINUTES))).toBe(target);
  });

  it('applies to later edits by the creator', () => {
    const now = after(TEN_MINUTES + 1);
    expect(applyModified(target, alice, now)).toEqual({
      ...target,
      modified: now.toISOString(),
      modifiedBy: alice
    });
  });

  it('applies to all edits by other users', () => {
    const now = after(1000);
    expect(applyModified(target, bob, now)).toEqual({
      ...target,
      modified: now.toISOString(),
      modifiedBy: bob
    });
  });

  it('applies if the target has no valid creation info', () => {
    const now = after(1000);
    const { created: _, ...noCreated } = target;
    expect(applyModified(noCreated, alice, now)).toHaveProperty('modifiedBy', alice);
    expect(applyModified({ ...target, created: 'garbage' }, alice, now)).toHaveProperty('modifiedBy', alice);
  });
});
