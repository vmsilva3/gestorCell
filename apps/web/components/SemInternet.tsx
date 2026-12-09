'use client';

import { useSyncExternalStore } from 'react';

function assinar(o: () => void) {
  window.addEventListener('online', o);
  window.addEventListener('offline', o);
  return () => { window.removeEventListener('online', o); window.removeEventListener('offline', o); };
}

/** Se o navegador está com internet (no servidor, sempre sim). */
export function useOnline(): boolean {
  return useSyncExternalStore(assinar, () => navigator.onLine, () => true);
}
