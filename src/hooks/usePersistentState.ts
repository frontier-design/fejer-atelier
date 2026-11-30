import { useEffect, useState } from 'react';

/** useState that remembers its value in this browser. Storage can be missing or blocked, so every
 * read and write is guarded and the initial value (or the function giving it) stands in. */
export function usePersistentState<T>(key: string, initial: T | (() => T), isValid: (v: unknown) => v is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw);
        if (isValid(parsed)) return parsed;
      }
    } catch {
      /* no storage: the initial value stands */
    }
    return initial instanceof Function ? initial() : initial;
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }, [key, value]);

  return [value, setValue] as const;
}
