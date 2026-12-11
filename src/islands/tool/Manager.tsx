import { useEffect, useState } from "react";
import { Sheet } from "../../components/react/Sheet";
import { formatBytes } from "../../tool/catalog";
import type { DownloadedModel } from "../../tool/controller";

interface Props {
  open: boolean;
  onClose: () => void;
  load: () => Promise<DownloadedModel[]>;
  remove: (modelId: string) => Promise<void>;
}

/** Downloaded-voices manager: what is stored on this device, with sizes, and a way to delete it. */
export function Manager({ open, onClose, load, remove }: Props) {
  const [items, setItems] = useState<DownloadedModel[] | null>(null);

  useEffect(() => {
    if (open) void load().then(setItems);
  }, [open, load]);

  const total = items?.reduce((n, i) => n + i.bytes, 0) ?? 0;
  return (
    <Sheet open={open} onClose={onClose} title="Downloaded voices" side="right">
      <p className="help">
        Voices are stored in this browser, on this device only. Deleting one
        frees the space; it downloads again when you next use it.
      </p>
      {items === null && <p>Loading…</p>}
      {items?.length === 0 && <p>Nothing is downloaded.</p>}
      {items && items.length > 0 && (
        <ul className="manager">
          {items.map((i) => (
            <li key={i.modelId}>
              <span>
                {i.name}{" "}
                <span className="tabular help">
                  {i.bytes > 1 ? formatBytes(i.bytes) : ""}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                aria-label={`Delete ${i.name}`}
                onClick={() =>
                  void remove(i.modelId).then(() => load().then(setItems))
                }
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      {items && items.length > 0 && (
        <p className="help tabular">Total {formatBytes(total)}</p>
      )}
    </Sheet>
  );
}
