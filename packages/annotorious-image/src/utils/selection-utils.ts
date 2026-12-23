/** A click that should add to / toggle the selection rather than replace it **/
export const isMultiSelectClick = (event: PointerEvent, multiSelect?: boolean) =>
  Boolean(multiSelect) && (event.shiftKey || event.ctrlKey || event.metaKey);

/**
 * Computes the next selection after the user clicked an annotation (or empty
 * space, if id is undefined). Returns undefined if the selection should stay
 * as it is.
 */
export const updateSelection = (
  id: string | undefined,
  event: PointerEvent,
  selected: readonly { id: string }[],
  multiSelect?: boolean
): string | string[] | undefined => {
  const isMultiSelect = isMultiSelectClick(event, multiSelect);

  // Empty space: clear, unless a modifier-click (which leaves the selection as-is)
  if (id === undefined)
    return isMultiSelect ? undefined : [];

  if (!isMultiSelect) return id;

  const ids = selected.map(item => item.id);
  return ids.includes(id) ? ids.filter(current => current !== id) : [...ids, id];
}
