import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createImageAnnotator, Origin, type ImageAnnotator } from '@annotorious/image';
import { BroadcastSync } from '../../plugin-broadcast-sync/src';
import { PresencePlugin } from '../src';
import { ANNA, annotation, BEN, createProvider, ellipse, line, multiPolygon, point, polygon, rect, update } from './fixtures';

describe('PresencePlugin', () => {

  const annotators: ImageAnnotator[] = [];

  /** An image with 640 x 400 pixels, displayed at 50% **/
  const createAnnotator = () => {
    const img = document.createElement('img');
    Object.defineProperty(img, 'naturalWidth', { value: 640 });
    Object.defineProperty(img, 'naturalHeight', { value: 400 });
    document.body.appendChild(img);

    vi.spyOn(img, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 200));

    const anno = createImageAnnotator(img);
    annotators.push(anno);
    return anno;
  }

  const setup = () => {
    const anno = createAnnotator();
    const { receive, ...connection } = createProvider();
    const plugin = anno.addPlugin(PresencePlugin, { provider: connection.provider });
    flush();

    return {
      ...connection,
      anno,
      plugin,
      receive: (...args: Parameters<typeof receive>) => { receive(...args); flush(); }
    };
  }

  const markers = (anno: ImageAnnotator) =>
    [...anno.element.querySelectorAll<HTMLElement>('.a9s-presence-marker')];

  const labels = (marker: HTMLElement) =>
    [...marker.querySelectorAll('.a9s-presence-flag span')].map(el => el.textContent);

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('a9s-presence-flag') ? 40 : 320;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('a9s-presence-flag') ? 20 : 200;
    });
  });

  afterEach(() => {
    annotators.splice(0).forEach(anno => anno.destroy());
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('shows an outline and a flag for annotations selected by others', () => {
    const { anno, receive } = setup();
    anno.setAnnotations([annotation('a'), annotation('b')]);
    receive(update(ANNA, ['a']));

    const [marker] = markers(anno);
    expect(markers(anno)).toHaveLength(1);
    expect(marker!.dataset.id).toBe('a');
    expect(labels(marker!)).toEqual(['Anna']);
    expect(marker!.querySelector('g')!.getAttribute('transform')).toBe('matrix(0.5 0 0 0.5 0 0)');
    expect(marker!.querySelector<HTMLElement>('.a9s-presence-flag')!.style.transform).toBe('translate(50px, 30px)');

    receive(update(ANNA));
    expect(markers(anno)).toHaveLength(0);
  });

  it.each(Object.entries({
    rectangle: rect(100, 100, 100, 50, 0.5),
    polygon: polygon([100, 100], [200, 100], [150, 200]),
    multipolygon: multiPolygon([[100, 100], [200, 100], [150, 200]], [[300, 100], [320, 100], [320, 120]]),
    ellipse: ellipse(200, 200, 50, 50),
    line: line([100, 100], [200, 200]),
    point: point(200, 200)
  }))('supports all shapes: %s', (_, shape) => {
    const { anno, receive } = setup();
    anno.setAnnotations([annotation('a', shape)]);
    receive(update(ANNA, ['a']));

    const [marker] = markers(anno);
    expect(marker!.querySelector<HTMLElement>('.a9s-presence-flag')!.style.visibility).toBe('visible');
    expect(marker!.querySelectorAll('.a9s-presence-outline')).toHaveLength(1);
  });

  it('follows edits, and shows annotations that arrive later', () => {
    const { anno, receive } = setup();
    receive(update(ANNA, ['a']));
    expect(markers(anno)).toHaveLength(0);

    anno.setAnnotations([annotation('a')]);
    flush();
    const [marker] = markers(anno);

    anno.updateAnnotation(annotation('a', rect(200, 100, 100, 100)));
    flush();
    expect(markers(anno)[0]).toBe(marker);
    expect(marker!.querySelector<HTMLElement>('.a9s-presence-flag')!.style.transform).toBe('translate(100px, 30px)');

    anno.removeAnnotation('a');
    flush();
    expect(markers(anno)).toHaveLength(0);
  });

  it('combines several users in one flag, and lists each user once', () => {
    const { anno, receive } = setup();
    anno.setAnnotations([annotation('a')]);

    receive(update(ANNA, ['a']), { peerId: 'second-tab', state: update(ANNA, ['a']) }, update(BEN, ['a']));
    expect(markers(anno).map(labels)).toEqual([['Anna', 'Ben']]);

    receive(...['1', '2', '3', '4'].map(id => update({ id, name: id }, ['a'])));
    expect(markers(anno).map(labels)).toEqual([['1', '2', '+2']]);
  });

  it('hides the outline, but not the flag, while the user has selected the same annotation', () => {
    const { anno, receive } = setup();
    anno.setAnnotations([annotation('a')]);
    receive(update(ANNA, ['a']));

    anno.setSelected('a');
    flush();
    const [marker] = markers(anno);
    expect(marker!.querySelector('.a9s-presence-outline')).toBeNull();
    expect(labels(marker!)).toEqual(['Anna']);

    anno.cancelSelected();
    flush();
    expect(marker!.querySelector('.a9s-presence-outline')).not.toBeNull();
  });

  it('hides the flag of annotations that are out of view', () => {
    const { anno, receive } = setup();
    anno.setAnnotations([annotation('a', rect(1000, 100, 50, 50))]);
    receive(update(ANNA, ['a']));
    expect(markers(anno)[0]!.querySelector<HTMLElement>('.a9s-presence-flag')!.style.visibility).toBe('hidden');
  });

  it('respects setVisible and setFilter', () => {
    const { anno, receive } = setup();
    anno.setAnnotations([annotation('a'), annotation('b')]);
    receive(update(ANNA, ['a', 'b']));

    const ids = () => { flush(); return markers(anno).map(el => el.dataset.id); };
    expect(ids()).toEqual(['a', 'b']);

    anno.setFilter(a => a.id === 'b');
    expect(ids()).toEqual(['b']);

    anno.setVisible(false);
    expect(ids()).toEqual([]);

    anno.setVisible(true);
    anno.setFilter(undefined);
    expect(ids()).toEqual(['a', 'b']);
  });

  it('shows who is drawing', () => {
    const { anno, receive } = setup();
    receive(update(ANNA, [], ['d']));
    anno.store.startDraft({ draftId: 'd', target: { selector: rect(0, 0, 10, 10) } }, Origin.REMOTE);
    flush();

    expect(markers(anno)[0]!.classList.contains('draft')).toBe(true);
    expect(labels(markers(anno)[0]!)).toEqual(['Anna']);
  });

  it('cleans up on destroy', () => {
    const { anno, listeners, plugin, publish } = setup();
    plugin.destroy();

    expect(anno.element.querySelector('.a9s-presence-layer')).toBeNull();
    expect(listeners.size).toBe(0);
    expect(publish).toHaveBeenLastCalledWith(undefined);
  });

  it('works with BroadcastSync', async () => {
    const channel = `test-${crypto.randomUUID()}`;
    const wait = () => new Promise(resolve => setTimeout(resolve, 30)).then(flush);

    const connect = (name: string) => {
      const anno = createAnnotator();
      anno.setUser({ id: name, name });
      const sync = anno.addPlugin(BroadcastSync, { channel, heartbeatInterval: 0 });
      anno.addPlugin(PresencePlugin, { provider: sync.presence });
      return { anno, sync };
    }

    const a = connect('Anna');
    const b = connect('Ben');

    a.anno.store.addAnnotation({ id: 'a', bodies: [], target: { annotationId: 'a', selector: rect(10, 10, 20, 20) } });
    a.anno.setSelected('a');
    await wait();
    expect(markers(b.anno).map(labels)).toEqual([['Anna']]);
    expect(markers(a.anno)).toHaveLength(0);

    const c = connect('Chidi');
    await wait();
    expect(markers(c.anno).map(labels)).toEqual([['Anna']]);

    a.anno.destroy();
    await wait();
    expect(markers(b.anno)).toHaveLength(0);
  });

});
