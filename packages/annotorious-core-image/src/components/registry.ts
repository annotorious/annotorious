export interface RegistryChange<V> {

  /** The new entry, as returned by `get` **/
  added?: V;

  /** The removed entry, as previously returned by `get` **/
  removed?: V;

}

/**
 * Common registry helper for Tool and Editor registries. Values are registered
 * under a key `K`, and looked up with a query `Q`. By default, that's the key.
 */
export interface Registry<K, V, Q = K> {

  /** The latest registered value that matches the query **/
  get(query: Q): V | undefined;

  keys(): K[];

  /**
   * Registers a value, and returns a function that removes it again. The latest
   * matching registration wins. Removing it restores the one before, if any.
   */
  register(key: K, value: V): () => void;

  /** Get notified when something is registered or removed **/
  subscribe(onChange: (change: RegistryChange<V>) => void): () => void;

}

export const createRegistry = <K, V extends object, Q = K>(
  defaults: [K, V][],
  matches: (key: K, query: Q) => boolean = (key, query) => Object.is(key, query)
): Registry<K, V, Q> => {
  // All registrations, latest last
  let entries = defaults.map(([key, value]) => ({ key, value }));

  const listeners = new Set<(change: RegistryChange<V>) => void>();

  const notify = (change: RegistryChange<V>) => [...listeners].forEach(onChange => onChange(change));

  const register = (key: K, value: V) => {
    // Copy, so that registering the same object twice results in distinct entries
    const entry = { key, value: { ...value } };

    entries = [...entries, entry];
    notify({ added: entry.value });

    return () => {
      if (!entries.includes(entry)) return;

      entries = entries.filter(e => e !== entry);
      notify({ removed: entry.value });
    }
  }

  const subscribe = (onChange: (change: RegistryChange<V>) => void) => {
    listeners.add(onChange);
    return () => { listeners.delete(onChange); };
  }

  return {
    get: query => entries.findLast(({ key }) => matches(key, query))?.value,
    keys: () => [...new Set(entries.map(({ key }) => key))],
    register,
    subscribe
  };
}
