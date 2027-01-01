import type OpenSeadragon from 'openseadragon';
import { createMemo, createRoot, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '@annotorious/core';
import { createImageAnnotationStore, type RuntimeImageAnnotation, type RuntimeImageAnnotationTarget } from '@annotorious/core-image';
import { buildAnnotationIndexes } from '../../src/state/annotation-indexes';
import { buildImageRegistry } from '../../src/state/image-registry';

vi.mock('openseadragon', () => ({ default: {} }));

describe('image registry reactivity', () => {
  it('updates image lists and bounds-dependent computations while keeping lookups synchronous', () => {
    const worldHandlers = new Map<string, (event: never) => void>();
    const imageHandlers = new Map<string, (event: never) => void>();
    const items: OpenSeadragon.TiledImage[] = [];
    const viewer = {
      removeHandler: vi.fn(),
      world: {
        addHandler: (name: string, handler: (event: never) => void) => worldHandlers.set(name, handler),
        removeHandler: (name: string) => worldHandlers.delete(name),
        getItemCount: () => items.length,
        getItemAt: (index: number) => items[index]
      }
    } as unknown as OpenSeadragon.Viewer;
    const image = {
      viewer,
      getRotation: () => 0,
      addHandler: (name: string, handler: (event: never) => void) => imageHandlers.set(name, handler),
      removeHandler: (name: string) => imageHandlers.delete(name)
    } as unknown as OpenSeadragon.TiledImage;
    items.push(image);
    const onChange = vi.fn();
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const { registry, setOnChange } = buildImageRegistry(viewer, store);
    setOnChange(onChange);

    createRoot(dispose => {
      let left = 10;
      const images = createMemo(() => registry.all().map(item => item.source));
      const bounds = createMemo(() => {
        registry.get('image');
        return left;
      });
      flush();
      expect(images()).toEqual([]);
      expect(bounds()).toBe(10);

      registry.register(image, 'image');
      expect(registry.get('image')).toBe(image);
      const entry = registry.all()[0];
      registry.register(image, 'image');
      expect(registry.all()[0]).toBe(entry);
      flush();
      expect(images()).toEqual(['image']);

      left = 20;
      imageHandlers.get('bounds-change')!({ eventSource: image } as never);
      flush();
      expect(bounds()).toBe(20);
      expect(onChange).toHaveBeenLastCalledWith('bounds', 'image');

      const secondImage = {
        viewer,
        getRotation: () => 0,
        addHandler: vi.fn(),
        removeHandler: vi.fn()
      } as unknown as OpenSeadragon.TiledImage;
      items.push(secondImage);
      expect(() => registry.register(secondImage, 'image')).toThrow('already registered');
      registry.register(secondImage, 'second');
      flush();
      expect(images()).toEqual(['image', 'second']);

      items.reverse();
      worldHandlers.get('item-index-change')!(undefined as never);
      flush();
      expect(images()).toEqual(['second', 'image']);

      registry.unregister('second');
      flush();
      expect(images()).toEqual(['image']);
      expect(secondImage.removeHandler).toHaveBeenCalledWith('bounds-change', expect.any(Function));

      items.pop();
      worldHandlers.get('remove-item')!({ item: image } as never);
      expect(registry.get('image')).toBeUndefined();
      flush();
      expect(images()).toEqual([]);
      expect(imageHandlers.has('bounds-change')).toBe(false);
      dispose();
    });

    registry.destroy();
    expect(worldHandlers.size).toBe(0);
  });
});

describe('single-image registration', () => {
  const sourceLessAnnotation = (): RuntimeImageAnnotation => ({
    id: 'a',
    bodies: [],
    target: {
      annotationId: 'a',
      selector: {
        type: 'POINT',
        geometry: { x: 10, y: 10, bounds: { minX: 10, minY: 10, maxX: 10, maxY: 10 } }
      }
    }
  });

  const setup = (initiallyOpen: boolean) => {
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const worldHandlers = new Map<string, (event: never) => void>();
    const viewerHandlers = new Map<string, () => void>();
    const items: OpenSeadragon.TiledImage[] = [];
    const viewer = {
      isOpen: () => initiallyOpen,
      addHandler: (name: string, handler: () => void) => viewerHandlers.set(name, handler),
      removeHandler: (name: string) => viewerHandlers.delete(name),
      world: {
        addHandler: (name: string, handler: (event: never) => void) => worldHandlers.set(name, handler),
        removeHandler: (name: string) => worldHandlers.delete(name),
        getItemCount: () => items.length,
        getItemAt: (index: number) => items[index]
      }
    } as unknown as OpenSeadragon.Viewer;
    const image = () => ({
      viewer,
      getRotation: () => 0,
      addHandler: vi.fn(),
      removeHandler: vi.fn()
    }) as unknown as OpenSeadragon.TiledImage;
    const add = (item: OpenSeadragon.TiledImage) => {
      items.push(item);
      worldHandlers.get('add-item')?.({ item } as never);
    };
    const remove = (item: OpenSeadragon.TiledImage) => {
      items.splice(items.indexOf(item), 1);
      worldHandlers.get('remove-item')?.({ item } as never);
    };
    return { viewer, store, items, viewerHandlers, worldHandlers, image, add, remove };
  };

  it('registers an already-open image and lets the host assign it a source', () => {
    const { viewer, store, items, viewerHandlers, worldHandlers, image } = setup(true);
    const tiledImage = image();
    items.push(tiledImage);
    const { registry, setOnChange } = buildImageRegistry(viewer, store);
    const onChange = vi.fn();
    setOnChange(onChange);
    registry.startAutoRegistration();

    expect(onChange).toHaveBeenCalledWith('order', undefined);
    expect(registry.all()).toEqual([{ source: undefined, tiledImage }]);
    expect(registry.get(undefined)).toBe(tiledImage);
    expect(registry.resolveSource(undefined)).toBeUndefined();

    registry.register(tiledImage, 'slide-1');
    expect(registry.get(undefined)).toBeUndefined();
    expect(registry.resolveSource(undefined)).toBe('slide-1');
    expect(registry.get('slide-1')).toBe(tiledImage);
    registry.destroy();
    expect(viewerHandlers.size).toBe(0);
    expect(worldHandlers.size).toBe(0);
  });

  it('waits for open and does not infer a source for multiple images', () => {
    const { viewer, store, viewerHandlers, image, add, remove } = setup(false);
    const first = image();
    const second = image();
    const { registry } = buildImageRegistry(viewer, store);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    registry.startAutoRegistration();

    add(first);
    expect(registry.all()).toEqual([]);
    registry.register(first, 'first');
    expect(registry.resolveSource(undefined)).toBeNull();
    add(second);
    viewerHandlers.get('open')!();
    expect(registry.resolveSource(undefined)).toBeNull();
    expect(warn).toHaveBeenCalledOnce();

    remove(second);
    expect(registry.resolveSource(undefined)).toBe('first');
    registry.destroy();
    warn.mockRestore();
  });

  it('automatically registers a single image when the viewer opens', () => {
    const { viewer, store, viewerHandlers, image, add } = setup(false);
    const tiledImage = image();
    const { registry } = buildImageRegistry(viewer, store);
    registry.startAutoRegistration();
    add(tiledImage);
    expect(registry.all()).toEqual([]);

    viewerHandlers.get('open')!();
    expect(registry.all()).toEqual([{ source: registry.getSource(tiledImage), tiledImage }]);
    expect(registry.get(undefined)).toBe(tiledImage);
    registry.destroy();
  });

  it('does not silently move source-less annotations onto a replacement image', () => {
    const { viewer, store, items, viewerHandlers, image, add, remove } = setup(true);
    const first = image();
    items.push(first);
    const { registry } = buildImageRegistry(viewer, store);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    registry.startAutoRegistration();
    expect(registry.resolveSource(undefined)).toBe(registry.getSource(first));

    const annotation = sourceLessAnnotation();
    store.addAnnotation(annotation);
    store.startDraft({ draftId: 'draft', target: { selector: annotation.target.selector }, bodies: [] });

    remove(first);
    const replacement = image();
    add(replacement);
    viewerHandlers.get('open')!();
    expect(registry.resolveSource(undefined)).toBeNull();
    expect(warn).toHaveBeenCalledOnce();

    const withSource: RuntimeImageAnnotationTarget = { ...annotation.target, source: 'first' };
    store.updateTarget(withSource);
    expect(registry.resolveSource(undefined)).toBeNull();
    store.cancelDraft('draft');
    expect(registry.resolveSource(undefined)).toBe(registry.getSource(replacement));
    registry.destroy();
    warn.mockRestore();
  });

  it('clears the old binding after index observers process the last removal', () => {
    const { viewer, store, items, viewerHandlers, image, add, remove } = setup(true);
    const first = image();
    items.push(first);
    const { registry } = buildImageRegistry(viewer, store);
    const indexes = buildAnnotationIndexes(store, registry.resolveSource);
    const unobserve = vi.spyOn(store, 'unobserve');
    registry.startAutoRegistration();

    const annotation = sourceLessAnnotation();
    store.addAnnotation(annotation);
    store.deleteAnnotation(annotation.id);
    expect(indexes.all(undefined)).toHaveLength(0);

    remove(first);
    const replacement = image();
    add(replacement);
    viewerHandlers.get('open')!();
    store.addAnnotation(annotation);
    expect(indexes.all(undefined)).toHaveLength(1);

    registry.destroy();
    expect(unobserve).toHaveBeenCalledOnce();
    indexes.destroy();
  });
});
