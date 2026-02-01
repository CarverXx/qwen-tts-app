import { useState, useCallback } from 'react';
import { getStorageItem, setStorageItem } from '../utils/storage';

/**
 * A useState hook that syncs to localStorage.
 * Reads initial value from localStorage on mount, writes on every state change.
 *
 * Usage:
 *   const [speaker, setSpeaker] = usePersistedState('chat-speaker', 'Ryan');
 */
export function usePersistedState<T>(
  key: string,
  defaultValue: T,
): [T, (value: T | ((prev: T) => T)) => void] {
  const [state, setStateRaw] = useState<T>(() => getStorageItem(key, defaultValue));

  const setState = useCallback(
    (value: T | ((prev: T) => T)) => {
      setStateRaw((prev) => {
        const next = typeof value === 'function'
          ? (value as (prev: T) => T)(prev)
          : value;
        setStorageItem(key, next);
        return next;
      });
    },
    [key],
  );

  return [state, setState];
}
