import { createSignal, onCleanup } from 'solid-js';
import type { Registry } from '../components';

/** A reactive `registry.get`, which updates when something is registered or removed **/
export const createRegistrySignal = <K, V>(registry: Pick<Registry<K, V>, 'get' | 'subscribe'>) => {
  const [version, setVersion] = createSignal(0, { ownedWrite: true });

  onCleanup(registry.subscribe(() => setVersion(value => value + 1)));

  return (key: K): V | undefined => {
    version();
    return registry.get(key);
  }
}
