import type { Annotator, SelectedItem } from '@annotorious/core';

interface FakeAnnotatorOpts {

  annotations?: { id: string, label?: string }[];

  selected?: SelectedItem[];

  hovered?: string;

}

/** Minimal stand-in for a vanilla annotator: just enough for the hooks under test. */
export const createFakeAnnotator = (opts: FakeAnnotatorOpts = {}) => {
  const annotations = opts.annotations ?? [];

  const byId = new Map(annotations.map(a => [a.id, a]));

  return {
    getAnnotations: () => annotations.map(a => ({ ...a })),
    getAnnotationById: (id: string) => {
      const a = byId.get(id);
      return a ? { ...a } : undefined;
    },
    store: {
      observe: () => {},
      unobserve: () => {}
    },
    state: {
      hover: { current: opts.hovered ?? null, listen: () => () => {} },
      selection: { selected: opts.selected ?? [], event: null, listen: () => () => {} }
    },
    on: () => {},
    off: () => {}
  } as unknown as Annotator;
}
