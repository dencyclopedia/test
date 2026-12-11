import { useState } from "react";
import { CopyButton } from "./CopyButton";
import { Knob } from "./Knob";
import { Popover } from "./Popover";
import { Sheet } from "./Sheet";
import { Slider } from "./Slider";
import { ToastProvider, useToast } from "./Toast";
import { Tooltip } from "./Tooltip";

/** Interactive demos for the /_dev/ gallery. */
export function Demos() {
  return (
    <ToastProvider>
      <DemosInner />
    </ToastProvider>
  );
}

function DemosInner() {
  const [speed, setSpeed] = useState(1);
  const [pitch, setPitch] = useState(0);
  const [sheet, setSheet] = useState(false);
  const toast = useToast();

  return (
    <div className="demo-grid">
      <div data-testid="demo-slider">
        <Slider
          label="Speed"
          min={0.5}
          max={2}
          step={0.1}
          value={speed}
          onChange={setSpeed}
          format={(v) => `${v.toFixed(1)}×`}
        />
      </div>
      <div data-testid="demo-knob">
        <Knob
          label="Pitch"
          min={-12}
          max={12}
          step={1}
          value={pitch}
          onChange={setPitch}
          format={(v) => `${v > 0 ? "+" : ""}${v} st`}
        />
      </div>
      <div>
        <Popover trigger="More settings" label="More settings">
          <p>Extra options live here.</p>
          <button type="button" className="btn btn-primary">
            Apply
          </button>
        </Popover>
      </div>
      <div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setSheet(true)}
        >
          Open sheet
        </button>
        <Sheet
          open={sheet}
          onClose={() => setSheet(false)}
          title="Choose a voice"
        >
          <p>
            Sheet content. Esc or the close button returns focus to the trigger.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setSheet(false)}
          >
            Done
          </button>
        </Sheet>
      </div>
      <div>
        <Tooltip text="Download as WAV, never uploaded by us">
          <button type="button" className="btn btn-secondary">
            Hover or focus me
          </button>
        </Tooltip>
      </div>
      <div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => toast.show("Voice downloaded")}
        >
          Show toast
        </button>
      </div>
      <div>
        <CopyButton
          text="https://example.com/?voice=af_heart"
          label="Copy link"
        />
      </div>
    </div>
  );
}
