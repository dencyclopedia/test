// Fake engine descriptor and client factory. Not in registry/models.json (it must never ship as a
// real model): the tool offers it only in dev builds and tests.
import {
  createEngineClient,
  type EngineClient,
} from "../../core/engine-client";
import type { FakeOptions } from "./adapter";

export const FAKE_MODEL = {
  id: "fake",
  name: "Fake engine (dev)",
  voices: [
    { id: "fake-a", name: "Aria", gender: "female" as const },
    { id: "fake-b", name: "Bram", gender: "male" as const },
    { id: "fake-c", name: "Cleo", gender: "female" as const },
  ],
  settings: [
    {
      key: "speed",
      label: "Speed",
      type: "range" as const,
      min: 0.5,
      max: 2,
      step: 0.05,
      default: 1,
    },
  ],
};

/** Start the fake engine in a module worker. */
export function createFakeClient(options: FakeOptions = {}): EngineClient {
  return createEngineClient(
    () =>
      new Worker(new URL("./fake.worker.ts", import.meta.url), {
        type: "module",
        name: JSON.stringify(options),
      }),
  );
}
