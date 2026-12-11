// The live word glow (docs/DESIGN.md §6.1): a transparent mirror of the textarea's text drawn on top
// of it, with the sentence being spoken softly highlighted and the current word underlined and
// coloured. The real <textarea> stays editable and is what assistive technology reads; the overlay
// is aria-hidden and ignores the pointer.
import { useEffect, useRef, useState, type RefObject } from "react";
import { chunkAt, wordIndexAt } from "../../core/timing";
import type { ToolController, ToolState } from "../../tool/controller";

interface Props {
  controller: ToolController;
  state: ToolState;
  area: RefObject<HTMLTextAreaElement | null>;
}

interface Active {
  word: { start: number; end: number } | null;
  sentence: { start: number; end: number } | null;
}
const none: Active = { word: null, sentence: null };

/** Follow the player's position: the word and sentence being spoken, or none. */
function useActive(controller: ToolController, s: ToolState): Active {
  const [active, setActive] = useState<Active>(none);
  const timeline = s.timeline;
  const live =
    (s.phase === "playing" || s.phase === "paused") &&
    s.generatedText === s.text;

  useEffect(() => {
    if (!live) {
      setActive(none);
      return undefined;
    }
    let id = 0;
    let lastWord = -2;
    let lastChunk = -2;
    const read = () => {
      const pos = controller.livePosition();
      const wi = wordIndexAt(timeline, pos);
      const ci = chunkAt(timeline, pos);
      if (wi !== lastWord || (ci?.index ?? -1) !== lastChunk) {
        lastWord = wi;
        lastChunk = ci?.index ?? -1;
        const w = wi >= 0 ? timeline.words[wi]! : null;
        setActive({
          word: w ? { start: w.start, end: w.end } : null,
          sentence: ci ? { start: ci.start, end: ci.end } : null,
        });
      }
    };
    read();
    if (s.phase === "paused") return undefined;
    const tick = () => {
      read();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [controller, timeline, live, s.phase]);

  return active;
}

export function HighlightOverlay({ controller, state: s, area }: Props) {
  const active = useActive(controller, s);
  const [scroll, setScroll] = useState(0);
  const inner = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLElement>(null);

  // Keep the textarea scrolled with the overlay, and the spoken word in view.
  useEffect(() => {
    const ta = area.current;
    if (!ta) return undefined;
    const onScroll = () => setScroll(ta.scrollTop);
    ta.addEventListener("scroll", onScroll, { passive: true });
    return () => ta.removeEventListener("scroll", onScroll);
  }, [area]);

  useEffect(() => {
    const ta = area.current;
    const el = mark.current;
    if (!ta || !el) return;
    const top = el.offsetTop;
    const bottom = top + el.offsetHeight;
    if (top < ta.scrollTop || bottom > ta.scrollTop + ta.clientHeight)
      ta.scrollTop = Math.max(0, top - ta.clientHeight / 3);
  }, [active.word, area]);

  const text = s.text;
  const sent = active.sentence;
  if (!sent)
    return (
      <div className="tool__overlay" aria-hidden="true" data-testid="overlay" />
    );
  const w =
    active.word &&
    active.word.start >= sent.start &&
    active.word.end <= sent.end
      ? active.word
      : null;

  return (
    <div className="tool__overlay" aria-hidden="true" data-testid="overlay">
      <div
        ref={inner}
        className="tool__overlay-inner"
        style={{ transform: `translateY(${-scroll}px)` }}
      >
        {text.slice(0, sent.start)}
        <span className="hl-sentence" data-testid="hl-sentence">
          {w
            ? text.slice(sent.start, w.start)
            : text.slice(sent.start, sent.end)}
          {w && (
            <mark ref={mark} className="hl-word" data-testid="hl-word">
              {text.slice(w.start, w.end)}
            </mark>
          )}
          {w ? text.slice(w.end, sent.end) : ""}
        </span>
        {text.slice(sent.end)}
      </div>
    </div>
  );
}
