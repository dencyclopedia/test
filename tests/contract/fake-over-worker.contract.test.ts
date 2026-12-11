// The same contract, but across the worker message protocol (EngineClient <-> serveAdapter),
// using an in-memory MessageChannel instead of a real Worker.
import type { FakeOptions } from "../../src/engines/fake/adapter";
import { loopback } from "../helpers/loopback";
import { runAdapterContract } from "./adapter.contract";

const fast: FakeOptions = { downloadMs: 20, chunkDelayMs: 2 };
const longText =
  Array.from(
    { length: 6 },
    (_, i) =>
      `This is test sentence number ${i + 1}, and it carries a few more words to be long enough`,
  ).join(". ") + ".";

runAdapterContract("fake engine (over the worker protocol)", {
  make: () => loopback(fast),
  makeWithoutWebgpu: () => loopback({ ...fast, webgpu: false }),
  voiceId: "fake-a",
  longText,
});
