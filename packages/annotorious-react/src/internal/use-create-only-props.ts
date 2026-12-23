import { useEffect, useRef } from 'react';
import { dequal } from 'dequal/lite';
import { isDev, warnOnce } from './dev';

/**
 * @internal Dev-mode warning when props that only apply on creation change 
 * later. Changing them has no effect, so the warning points users to `key`.
 */
export const useCreateOnlyProps = (component: string, values: Record<string, unknown>) => {
  const initial = useRef(values);

  useEffect(() => {
    if (!isDev) return;

    for (const [key, value] of Object.entries(values)) {
      if (!dequal(initial.current[key], value))
        warnOnce(`${component}.${key}`,
          `<${component}> prop '${key}' only applies when the component mounts. ` +
          `Later changes are ignored. To re-create, change the component's 'key'.`);
    }
  });
}
