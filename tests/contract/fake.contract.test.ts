import { FakeAdapter } from "../../src/engines/fake/adapter";
import { fromAdapter, runAdapterContract } from "./adapter.contract";

const fast = { downloadMs: 20, chunkDelayMs: 2 };
const longText =
  Array.from(
    { length: 6 },
    (_, i) =>
      `This is test sentence number ${i + 1}, and it carries a few more words to be long enough`,
  ).join(". ") + ".";

runAdapterContract("fake engine (direct)", {
  make: () => fromAdapter(new FakeAdapter(fast)),
  makeWithoutWebgpu: () =>
    fromAdapter(new FakeAdapter({ ...fast, webgpu: false })),
  voiceId: "fake-a",
  longText,
});
