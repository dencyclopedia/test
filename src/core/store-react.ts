import { useSyncExternalStore } from "react";
import type { Store } from "./store";

/** Subscribe a React component to a slice of a store. The selector must return a stable value. */
export function useStore<T, S>(store: Store<T>, selector: (s: T) => S): S {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getState()),
  );
}
