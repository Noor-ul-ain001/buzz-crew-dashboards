"use client";

import { useEffect, useState } from "react";

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(m.matches);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Counts characters up from 0 to `total`, starting after `delay` ms. */
function useTyped(total: number, speed: number, delay: number, run = true) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (reduced) {
      setN(total);
      return;
    }
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += 1;
      setN(i);
      if (i < total) timer = setTimeout(tick, speed + Math.random() * speed * 0.6);
    };
    timer = setTimeout(tick, delay);
    return () => clearTimeout(timer);
  }, [total, speed, delay, run, reduced]);
  return n;
}

/**
 * Types several lines one after another with a blinking caret.
 * The full text is laid out invisibly underneath, so nothing jumps while typing.
 */
export function TypeLines({ lines, speed = 38, delay = 250 }: { lines: string[]; speed?: number; delay?: number }) {
  const total = lines.reduce((a, l) => a + l.length, 0);
  const n = useTyped(total, speed, delay);
  let left = n;
  const caretLine = lines.findIndex((l, i) => {
    const before = lines.slice(0, i + 1).reduce((a, x) => a + x.length, 0);
    return n < before || i === lines.length - 1;
  });
  return (
    <span aria-label={lines.join(" ")} role="text">
      {lines.map((line, i) => {
        const shown = line.slice(0, Math.max(0, Math.min(line.length, left)));
        left -= line.length;
        return (
          <span key={i} aria-hidden="true" className="block">
            <span className="inline-grid text-left">
              <span className="invisible col-start-1 row-start-1">{line}</span>
              <span className="col-start-1 row-start-1">
                {shown}
                {i === caretLine ? <span className={`bz-caret ${n >= total ? "bz-caret-done" : ""}`} /> : null}
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Placeholder that types a phrase, pauses, deletes it and moves on to the next. */
function useCyclingPlaceholder(phrases: string[]) {
  const reduced = useReducedMotion();
  const [text, setText] = useState(phrases[0]);
  useEffect(() => {
    if (reduced) {
      setText(phrases[0]);
      return;
    }
    let p = 0;
    let i = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const phrase = phrases[p];
      if (!deleting) {
        i += 1;
        setText(phrase.slice(0, i) + "▍");
        if (i >= phrase.length) {
          deleting = true;
          timer = setTimeout(step, 1800);
          return;
        }
        timer = setTimeout(step, 45 + Math.random() * 30);
      } else {
        i -= 1;
        setText(phrase.slice(0, Math.max(i, 0)) + "▍");
        if (i <= 0) {
          deleting = false;
          p = (p + 1) % phrases.length;
          timer = setTimeout(step, 350);
          return;
        }
        timer = setTimeout(step, 22);
      }
    };
    i = 0;
    setText("▍");
    timer = setTimeout(step, 900);
    return () => clearTimeout(timer);
  }, [phrases, reduced]);
  return text;
}

type FieldProps = { phrases: string[]; className?: string; label: string; name?: string };

export function TypingInput({
  phrases,
  className,
  label,
  value,
  onChange,
  onKeyDown,
}: FieldProps & {
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  const placeholder = useCyclingPlaceholder(phrases);
  return <input type="text" aria-label={label} placeholder={placeholder} className={className} value={value} onChange={onChange} onKeyDown={onKeyDown} />;
}

/** Enter submits the surrounding form; Shift+Enter adds a new line. */
export function TypingTextarea({ phrases, className, label, name, rows = 2 }: FieldProps & { rows?: number }) {
  const placeholder = useCyclingPlaceholder(phrases);
  return (
    <textarea
      rows={rows}
      name={name}
      aria-label={label}
      placeholder={placeholder}
      className={className}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && name && e.currentTarget.value.trim()) {
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }
      }}
    />
  );
}

/** Three bouncing dots, the "AI is typing" signal. */
export function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="Typing">
      <span className="bz-dot" />
      <span className="bz-dot [animation-delay:.15s]" />
      <span className="bz-dot [animation-delay:.3s]" />
    </span>
  );
}

/**
 * An AI reply that first shows typing dots, then types its text out,
 * then fades in whatever comes after it (buttons, chips).
 */
export function TypedReply({ text, after, wait = 1400, speed = 16 }: { text: string; after?: React.ReactNode; wait?: number; speed?: number }) {
  const reduced = useReducedMotion();
  const [thinking, setThinking] = useState(true);
  useEffect(() => {
    if (reduced) {
      setThinking(false);
      return;
    }
    const t = setTimeout(() => setThinking(false), wait);
    return () => clearTimeout(t);
  }, [wait, reduced]);
  const n = useTyped(text.length, speed, 80, !thinking);
  const done = n >= text.length;
  return (
    <span className="grid" aria-label={text} role="text">
      {/* invisible copy keeps the bubble at its final size */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">
        {text}
        {after}
      </span>
      <span aria-hidden="true" className="col-start-1 row-start-1">
        {thinking ? (
          <TypingDots />
        ) : (
          <>
            {text.slice(0, n)}
            {!done ? <span className="bz-caret" /> : null}
            {done && after ? <span className="bz-rise block">{after}</span> : null}
          </>
        )}
      </span>
    </span>
  );
}
