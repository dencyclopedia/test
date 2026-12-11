import { useRef } from "react";

interface KnobProps {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/**
 * Rotary control exposed as role="slider".
 * Keys: arrows ±step, PageUp/PageDown ±10 steps, Home/End min/max. Drag up/down with a pointer.
 */
export function Knob({
  label,
  min,
  max,
  step = 1,
  value,
  onChange,
  format,
}: KnobProps) {
  const drag = useRef<{ y: number; v: number } | null>(null);
  const text = format ? format(value) : String(value);
  const f = (value - min) / (max - min || 1);
  const angle = -135 + f * 270;
  const set = (v: number) => {
    const snapped = Math.round((v - min) / step) * step + min;
    onChange(clamp(Number(snapped.toFixed(6)), min, max));
  };

  const arc = (from: number, to: number) => {
    const p = (a: number) => {
      const r = ((a - 90) * Math.PI) / 180;
      return `${(24 + 18 * Math.cos(r)).toFixed(2)} ${(24 + 18 * Math.sin(r)).toFixed(2)}`;
    };
    return `M ${p(from)} A 18 18 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
  };

  return (
    <div className="knob">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
        aria-orientation="vertical"
        className="knob__dial"
        onKeyDown={(e) => {
          const big = step * 10;
          const map: Record<string, number | undefined> = {
            ArrowUp: value + step,
            ArrowRight: value + step,
            ArrowDown: value - step,
            ArrowLeft: value - step,
            PageUp: value + big,
            PageDown: value - big,
            Home: min,
            End: max,
          };
          const next = map[e.key];
          if (next !== undefined) {
            e.preventDefault();
            set(next);
          }
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, v: value };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dy = drag.current.y - e.clientY;
          set(drag.current.v + (dy / 150) * (max - min));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <path
            d={arc(-135, 135)}
            fill="none"
            stroke="var(--line)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {f > 0 && (
            <path
              d={arc(-135, angle)}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="4"
              strokeLinecap="round"
            />
          )}
          <line
            x1="24"
            y1="24"
            x2="24"
            y2="10"
            stroke="var(--text)"
            strokeWidth="3"
            strokeLinecap="round"
            transform={`rotate(${angle} 24 24)`}
          />
        </svg>
      </div>
      <div className="knob__label">{label}</div>
      <output className="tabular knob__value">{text}</output>
    </div>
  );
}
