import { useSyncExternalStore } from 'react';
import type { Mix, Tobacco } from '../types/shisha';

export interface SessionStart {
  mix?: Mix;
  tobacco?: Tobacco;
}

let start: SessionStart | null = null;
const listeners = new Set<() => void>();
const set = (next: SessionStart | null) => {
  start = next;
  listeners.forEach((l) => l());
};

/** Opens the form above the whole app, so it stays when the card it came from disappears. */
export const openSessionForm = (from: SessionStart) => set(from);
export const closeSessionForm = () => set(null);
export const useSessionForm = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => start,
  );
