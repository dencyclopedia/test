import { describe, expect, it, vi } from "vitest";
import {
  analyserLevels,
  appStore,
  createStore,
  initialState,
} from "../../src/core/store";

describe("createStore", () => {
  it("merges partial updates and notifies subscribers", () => {
    const s = createStore({ a: 1, b: 2 });
    const l = vi.fn();
    s.subscribe(l);
    s.setState({ a: 5 });
    expect(s.getState()).toEqual({ a: 5, b: 2 });
    expect(l).toHaveBeenCalledTimes(1);
  });

  it("supports updater functions", () => {
    const s = createStore({ n: 1 });
    s.setState((x) => ({ n: x.n + 1 }));
    expect(s.getState().n).toBe(2);
  });

  it("does not notify when nothing changed", () => {
    const s = createStore({ a: 1 });
    const l = vi.fn();
    s.subscribe(l);
    s.setState({ a: 1 });
    expect(l).not.toHaveBeenCalled();
  });

  it("unsubscribes and resets", () => {
    const s = createStore({ a: 1 });
    const l = vi.fn();
    const off = s.subscribe(l);
    off();
    s.setState({ a: 2 });
    expect(l).not.toHaveBeenCalled();
    s.reset();
    expect(s.getState().a).toBe(1);
  });
});

describe("appStore", () => {
  it("starts idle and exposes live analyser levels outside the reactive state", () => {
    expect(appStore.getState()).toEqual(initialState);
    expect(analyserLevels.bands).toHaveLength(16);
    expect(analyserLevels.level).toBe(0);
  });
});
