import { describe, expect, it } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../../src/model';
import { parseW3CBodies, serializeW3CBodies, type W3CAnnotationBody } from '../../src/model';
import { createAnnotationStore } from '../../src/state';

const tag = (value: string): W3CAnnotationBody => 
  ({ type: 'TextualBody', purpose: 'tagging', value });

describe('parseW3CBodies', () => {

  it('keeps existing body IDs', () => {
    const [body] = parseW3CBodies({ ...tag('a'), id: 'https://example.com/body/1' }, 'anno-1');
    expect(body!.id).toBe('https://example.com/body/1');
  });

  it('generates distinct IDs for identical bodies on different annotations', () => {
    const [a] = parseW3CBodies(tag('cat'), 'anno-1');
    const [b] = parseW3CBodies(tag('cat'), 'anno-2');

    expect(a!.id.startsWith('temp-')).toBe(true);
    expect(b!.id.startsWith('temp-')).toBe(true);
    expect(a!.id).not.toBe(b!.id);
  });

  it('generates distinct IDs for identical bodies on the same annotation', () => {
    const bodies = parseW3CBodies([tag('cat'), tag('cat')], 'anno-1');
    expect(bodies[0]!.id).not.toBe(bodies[1]!.id);
  });

  it('generates stable IDs when re-parsing the same annotation', () => {
    expect(parseW3CBodies([tag('a'), tag('b')], 'anno-1'))
      .toEqual(parseW3CBodies([tag('a'), tag('b')], 'anno-1'));
  });

  it('generates distinct IDs across calls without an annotation ID', () => {
    const [a] = parseW3CBodies(tag('cat'));
    const [b] = parseW3CBodies(tag('cat'));
    expect(a!.id).not.toBe(b!.id);
  });

  it('round-trips parse → serialize → parse', () => {
    const original: W3CAnnotationBody[] = [
      tag('cat'), 
      tag('cat'), 
      { ...tag('dog'), id: 'https://example.com/body/1' }
    ];

    const parsed = parseW3CBodies(original, 'anno-1');
    const serialized = serializeW3CBodies(parsed);

    // Generated IDs are stripped, real IDs are kept
    expect(serialized).toEqual(original);

    expect(parseW3CBodies(serialized, 'anno-1')).toEqual(parsed);
  });

});

describe('parsed bodies in the annotation store', () => {

  const toAnnotation = (id: string, bodies: W3CAnnotationBody[]): RuntimeAnnotation => ({
    id,
    target: { annotationId: id, selector: {} },
    bodies: parseW3CBodies(bodies, id).map(b => ({ ...b, annotationId: id }))
  });

  it('indexes identical bodies on different annotations separately', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();

    const a1 = toAnnotation('anno-1', [tag('cat')]);
    const a2 = toAnnotation('anno-2', [tag('cat')]);

    store.addAnnotation(a1);
    store.addAnnotation(a2);

    expect(store.getBody(a1.bodies[0]!.id)?.annotationId).toBe('anno-1');
    expect(store.getBody(a2.bodies[0]!.id)?.annotationId).toBe('anno-2');

    store.deleteBody({ id: a1.bodies[0]!.id, annotationId: 'anno-1' });

    expect(store.getAnnotation('anno-1')!.bodies).toHaveLength(0);
    expect(store.getAnnotation('anno-2')!.bodies).toHaveLength(1);
    expect(store.getBody(a2.bodies[0]!.id)?.annotationId).toBe('anno-2');
  });

});
