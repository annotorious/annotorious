/**
 * Common registry helper for Tool and Editor registries
 */
export interface Registry<K, V> {

  get(key: K): V | undefined;

  keys(): K[];

  /**
   * Registers a value, and returns a function that removes it again. The latest
   * registration for a key wins. Removing it restores the one before, if any.
   */
  register(key: K, value: V): () => void;

  /** Get notified when something is registered or removed **/
  subscribe(onChange: () => void): () => void;

}

export const createRegistry = <K, V extends object>(defaults: [K, V][]): Registry<K, V> => {
  // All registrations per key, latest last
  const entries = new Map<K, V[]>(defaults.map(([key, value]) => [key, [value]]));

  const listeners = new Set<() => void>();

  const notify = () => [...listeners].forEach(onChange => onChange());

  const register = (key: K, value: V) => {
    const entry = { ...value };

    entries.set(key, [...(entries.get(key) ?? []), entry]);
    notify();

    return () => {
      const current = entries.get(key);
      if (!current?.includes(entry)) return;

      const remaining = current.filter(e => e !== entry);

      if (remaining.length > 0)
        entries.set(key, remaining);
      else
        entries.delete(key);

      notify();
    }
  }

  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    return () => { listeners.delete(onChange); };
  }

  return {
    get: key => entries.get(key)?.at(-1),
    keys: () => [...entries.keys()],
    register,
    subscribe
  };
}
