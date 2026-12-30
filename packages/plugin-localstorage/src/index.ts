import type { AnyAnnotator, MountedPlugin } from '@annotorious/core';

export const DEFAULT_STORE_NAME = 'annotorious-localstorage';

export interface LocalStoragePluginOpts {

  /** The localStorage key. Use one per document. Default: 'annotorious-localstorage' **/
  storeName?: string;

}

/**
 * Restores annotations from localStorage, and saves them again on every change.
 */
export const LocalStoragePlugin = (
  anno: AnyAnnotator,
  opts: LocalStoragePluginOpts = {}
): MountedPlugin => {
  const { storeName = DEFAULT_STORE_NAME } = opts;

  const load = () => {
    try {
      const json = localStorage.getItem(storeName);
      if (json)
        anno.setAnnotations(JSON.parse(json));
    } catch (error) {
      console.error('[plugin-localstorage] Error loading from localStorage:', error);
    }
  }

  const save = () => {
    try {
      localStorage.setItem(storeName, JSON.stringify(anno.getAnnotations()));
    } catch (error) {
      console.error('[plugin-localstorage] Error saving to localStorage:', error);
    }
  }

  load();

  // Observes the store, rather than using anno.on(...): lifecycle events fire
  // once per annotation, and updates are delayed while the user is editing.
  anno.store.observe(save, { scope: 'annotations' });

  return {
    destroy: () => anno.store.unobserve(save)
  };
}
