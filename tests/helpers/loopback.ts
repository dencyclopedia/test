import { MessageChannel } from "node:worker_threads";
import { EngineClient } from "../../src/core/engine-client";
import { serveAdapter } from "../../src/core/engine-worker";
import { FakeAdapter, type FakeOptions } from "../../src/engines/fake/adapter";

/** A Worker look-alike: the client talks to port1, the "worker" serves port2. */
export function loopback(options: FakeOptions): EngineClient {
  const { port1, port2 } = new MessageChannel();
  serveAdapter(new FakeAdapter(options), {
    postMessage: (m, t) => port2.postMessage(m, t as never),
    addEventListener: (_type, l) =>
      port2.on("message", (data) => l({ data } as MessageEvent)),
  });
  const handlers = new Map<(e: MessageEvent) => void, (d: unknown) => void>();
  return new EngineClient({
    postMessage: (m, t) => port1.postMessage(m, t as never),
    addEventListener: ((type: string, l: (e: MessageEvent) => void) => {
      if (type !== "message") return;
      const h = (data: unknown) => l({ data } as MessageEvent);
      handlers.set(l, h);
      port1.on("message", h);
    }) as never,
    removeEventListener: (_t, l) => {
      const h = handlers.get(l);
      if (h) port1.off("message", h);
    },
    terminate: () => {
      port1.close();
      port2.close();
    },
  });
}
