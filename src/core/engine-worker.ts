// The worker side of the protocol: wires an Adapter to postMessage. An engine's worker file is
// just `serveAdapter(new MyAdapter(), self)`.
import type { Adapter, ClientMessage, WorkerMessage } from "./adapter";

/** What the server needs from a worker's global scope (or a MessagePort in tests). */
export interface ServerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (e: MessageEvent) => void): void;
}

export function serveAdapter(adapter: Adapter, scope: ServerScope): void {
  const running = new Map<number, AbortController>();
  const reply = (m: WorkerMessage, transfer?: Transferable[]) =>
    scope.postMessage(m, transfer);
  const fail = (id: number, e: unknown) =>
    reply({
      id,
      type: "error",
      message: e instanceof Error ? e.message : String(e),
    });

  scope.addEventListener("message", (e) => {
    const m = e.data as ClientMessage;
    switch (m.type) {
      case "capabilities":
        adapter.capabilities().then(
          (value) => reply({ id: m.id, type: "result", value }),
          (err) => fail(m.id, err),
        );
        break;
      case "load": {
        const ac = new AbortController();
        running.set(m.id, ac);
        adapter
          .load({
            device: m.device,
            signal: ac.signal,
            onProgress: (loaded, total) =>
              reply({ id: m.id, type: "progress", loaded, total }),
          })
          .then(
            (value) => reply({ id: m.id, type: "result", value }),
            (err) => fail(m.id, err),
          )
          .finally(() => running.delete(m.id));
        break;
      }
      case "speak": {
        const ac = new AbortController();
        running.set(m.id, ac);
        adapter
          .speak(
            {
              text: m.text,
              voiceId: m.voiceId,
              settings: m.settings,
              signal: ac.signal,
            },
            (chunk) =>
              reply({ id: m.id, type: "chunk", chunk }, [chunk.audio.buffer]),
          )
          .then(
            () => reply({ id: m.id, type: "done" }),
            (err) => fail(m.id, err),
          )
          .finally(() => running.delete(m.id));
        break;
      }
      case "extra": {
        const fn = adapter.extras?.[m.name];
        if (!fn) fail(m.id, new Error(`Unknown extra: ${m.name}`));
        else
          fn(...m.args).then(
            (value) => reply({ id: m.id, type: "result", value }),
            (err) => fail(m.id, err),
          );
        break;
      }
      case "cancel":
        running.get(m.target)?.abort();
        break;
      case "dispose":
        running.forEach((ac) => ac.abort());
        adapter.dispose();
        break;
    }
  });
}
