export const debounce = (fn: () => void, ms: number) => {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
  }

  const debounced = () => {
    cancel();
    timer = setTimeout(() => {
      timer = undefined;
      fn();
    }, ms);
  }

  return Object.assign(debounced, { cancel });
}
