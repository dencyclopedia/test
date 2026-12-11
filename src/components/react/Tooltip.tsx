import {
  cloneElement,
  useEffect,
  useId,
  useState,
  type ReactElement,
} from "react";

interface TooltipProps {
  text: string;
  /** One focusable element; it receives aria-describedby. */
  children: ReactElement<{ "aria-describedby"?: string }>;
}

/** Shows on hover and keyboard focus; Esc dismisses (WCAG 1.4.13). Never the only place for essential info. */
export function Tooltip({ text, children }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <span
      className="tooltip"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span role="tooltip" id={id} className="tooltip__bubble" hidden={!open}>
        {text}
      </span>
    </span>
  );
}
