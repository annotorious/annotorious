import { UserSelectAction, type Annotator, type SelectedItem } from '@annotorious/core';

interface FakeAnnotatorOpts {

  annotations?: { id: string, label?: string }[];

  selected?: SelectedItem[];

  hovered?: string;

  /** Select action per annotation ID (default: EDIT) */
  selectActions?: Record<string, UserSelectAction>;

  custom?: Record<string, unknown>;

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
      getAnnotation: (id: string) => byId.get(id),
      observe: () => {},
      unobserve: () => {}
    },
    state: {
      get: (id: string) => ({
        selected: (opts.selected ?? []).some(s => s.id === id),
        hovered: opts.hovered === id,
        ...(opts.custom?.[id] === undefined ? {} : { custom: opts.custom[id] })
      }),
      subscribe: () => () => {},
      hover: { current: opts.hovered ?? null, listen: () => () => {} },
      selection: { 
        selected: opts.selected ?? [], 
        event: null, 
        listen: () => () => {},
        evalSelectAction: (a: { id: string }) => opts.selectActions?.[a.id] ?? UserSelectAction.EDIT
      }
    },
    on: () => {},
    off: () => {}
  } as unknown as Annotator;
}
