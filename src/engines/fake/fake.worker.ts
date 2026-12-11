// Worker entry for the fake engine. Options (for tests) arrive as JSON in the worker name.
import { serveAdapter, type ServerScope } from "../../core/engine-worker";
import { FakeAdapter, type FakeOptions } from "./adapter";

let opts: FakeOptions = {};
try {
  opts = self.name ? (JSON.parse(self.name) as FakeOptions) : {};
} catch {
  /* ignore a malformed name */
}
serveAdapter(new FakeAdapter(opts), self as unknown as ServerScope);
