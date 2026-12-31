/** A click that should add to / toggle the selection rather than replace it **/
export const isMultiSelectClick = (event: PointerEvent, multiSelect?: boolean) =>
  Boolean(multiSelect) && (event.shiftKey || event.ctrlKey || event.metaKey);

/**
 * Modal mode locks a single selected annotation: the user can add to the selection
 * with a modifier-click, but not replace or clear it. A multi-selection isn't locked.
 */
export const isModalLocked = (selected: readonly { id: string }[], modalSelect?: boolean) =>
  Boolean(modalSelect) && selected.length === 1;

/**
 * Computes the next selection after the user clicked an annotation (or empty
 * space, if id is undefined). Returns undefined if the selection should stay
 * as it is.
 */
export const updateSelection = (
  id: string | undefined,
  event: PointerEvent,
  selected: readonly { id: string }[],
  multiSelect?: boolean,
  modalSelect?: boolean
): string | string[] | undefined => {
  const isMultiSelect = isMultiSelectClick(event, multiSelect);

  const isLocked = isModalLocked(selected, modalSelect);

  // Empty space: clear, unless a modifier-click (which leaves the selection as-is)
  if (id === undefined)
    return isMultiSelect || isLocked ? undefined : [];

  if (!isMultiSelect) return isLocked ? undefined : id;

  const ids = selected.map(item => item.id);
  if (!ids.includes(id)) return [...ids, id];

  return isLocked ? undefined : ids.filter(current => current !== id);
}
