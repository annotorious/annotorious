import { describe, expect, it, vi } from 'vitest';
import { createRegistry, createToolRegistry } from '../../src/components';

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

  it('does not share tools between registries', () => {
    const one = createToolRegistry();
    const two = createToolRegistry();

    one.register('custom', { component: () => null });

    expect(one.keys()).toContain('custom');
    expect(two.keys()).toEqual(['point', 'polygon', 'rectangle']);
  });

});
