import { create, type StateCreator } from "zustand";

let generation = 0;
const resets = new Set<() => void>();
export const getSessionGeneration = () => generation;
export function onSessionReset(reset: () => void) {
  resets.add(reset);
}
export function resetSessionStores() {
  generation++;
  for (const reset of resets) reset();
}
export function createSessionStore<T>(initializer: StateCreator<T>) {
  const store = create<T>(initializer);
  onSessionReset(() => store.setState(store.getInitialState(), true));
  return store;
}
