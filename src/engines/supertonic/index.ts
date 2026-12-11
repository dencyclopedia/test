import {
  createEngineClient,
  type EngineClient,
} from "../../core/engine-client";
import { MODELS_BASE } from "../../site.config";
import { SUPERTONIC_REVISION } from "./manifest";

export interface SupertonicLocations {
  weightsBase?: string;
  runtimeBase?: string;
}

/** Start Supertonic 3 in a module worker. */
export function createSupertonicClient(
  loc: SupertonicLocations = {},
): EngineClient {
  const name = JSON.stringify({
    weightsBase:
      loc.weightsBase ?? `${MODELS_BASE()}/supertonic-3/${SUPERTONIC_REVISION}`,
    runtimeBase: loc.runtimeBase ?? `${MODELS_BASE()}/runtime/ort-1.31.1`,
  });
  return createEngineClient(
    () =>
      new Worker(new URL("./supertonic.worker.ts", import.meta.url), {
        type: "module",
        name,
      }),
  );
}
