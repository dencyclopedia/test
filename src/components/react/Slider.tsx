import { useId } from "react";

interface SliderProps {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  /** Text for the current value, e.g. (v) => `${v.toFixed(1)}×`. */
  format?: (value: number) => string;
}

/** Native range input (full keyboard support) with a visible label and value. */
export function Slider({
  label,
  min,
  max,
  step = 1,
  value,
  onChange,
  format,
}: SliderProps) {
  const id = useId();
  const text = format ? format(value) : String(value);
  return (
    <div className="slider">
      <div className="slider__head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="tabular">
          {text}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
