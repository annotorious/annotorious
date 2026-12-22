import type { Selection } from '@annotorious/core';
import type { AnyAnnotator } from '../annotorious-provider';
import { useAnnotatorSnapshot, type SnapshotSource } from './use-annotator-snapshot';
import { useResolvedAnnotator } from './use-annotator';

const EMPTY: Selection = { selected: [] };

const selectionSource = (anno: AnyAnnotator): SnapshotSource<Selection> => ({
  subscribe: onChange => anno.state.selection.listen(onChange),
  read: () => {
    const { selected, event } = anno.state.selection;
    return event ? { selected, event } : { selected };
  }
});

const isSameSelection = (a: Selection, b: Selection) =>
  a.event === b.event &&
  a.selected.length === b.selected.length &&
  a.selected.every((item, idx) => 
    item.id === b.selected[idx]?.id && item.editable === b.selected[idx]?.editable);

/**
 * Returns the current selection, and re-renders when it changes.
 * 
 * TODO: resolve selected IDs to annotations, and keep them in sync with store updates
 */
export const useSelection = (annotator?: AnyAnnotator): Selection => {
  const anno = useResolvedAnnotator(annotator);
  return useAnnotatorSnapshot(anno, selectionSource, EMPTY, isSameSelection);
}
