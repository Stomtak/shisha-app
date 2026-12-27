import { useSyncExternalStore } from 'react';

export interface UndoOffer {
  text: string;
  run: () => void;
}

const VISIBLE_MS = 8000;
const DOUBLE_CLICK_MS = 500;

let offer: UndoOffer | null = null;
let timer = 0;
let lastAction = -Infinity;
const listeners = new Set<() => void>();

function set(next: UndoOffer | null): void {
  offer = next;
  window.clearTimeout(timer);
  if (next) timer = window.setTimeout(() => set(null), VISIBLE_MS);
  listeners.forEach((l) => l());
}

/** Shows "… Undo" at the bottom of the screen for a few seconds. */
export const offerUndo = (text: string, run: () => void) => set({ text, run });
export const dismissUndo = () => set(null);

export const useUndoOffer = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => offer,
  );

/**
 * For buttons that make their own row disappear: the second half of a double click
 * would otherwise hit whatever slides into its place.
 */
export function onceOnly(run: () => void, now = performance.now()): void {
  if (now - lastAction < DOUBLE_CLICK_MS) return;
  lastAction = now;
  run();
}
