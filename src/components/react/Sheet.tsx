import { useEffect, useId, useRef, type ReactNode } from "react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Slides from the bottom (mobile default) or the right. */
  side?: "bottom" | "right";
  children: ReactNode;
}

/** Modal sheet on the native <dialog>: focus trap, Esc to close and focus return come from the browser. */
export function Sheet({
  open,
  onClose,
  title,
  side = "bottom",
  children,
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // A click on the backdrop targets the dialog element itself.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClick = (e: MouseEvent) => {
      if (e.target === d) onClose();
    };
    d.addEventListener("click", onClick);
    return () => d.removeEventListener("click", onClick);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      className={`sheet sheet--${side}`}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <div className="sheet__head">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onClose}
          aria-label="Close"
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="sheet__body">{children}</div>
    </dialog>
  );
}
