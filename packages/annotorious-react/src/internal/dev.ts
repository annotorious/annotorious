// Consuming apps' bundlers statically replace `process.env.NODE_ENV`, 
// which strips all dev-only code from production builds.
declare const process: { env: { NODE_ENV?: string } };

export const isDev = typeof process !== 'undefined' && process.env.NODE_ENV !== 'production';

const warned = new Set<string>();

/** Logs a dev-mode warning, once per key. */
export const warnOnce = (key: string, message: string) => {
  if (!isDev || warned.has(key)) return;
  warned.add(key);
  console.warn(`[@annotorious/react] ${message}`);
}
