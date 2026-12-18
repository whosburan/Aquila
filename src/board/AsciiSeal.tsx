"use client";

import { useEffect, useRef, useState } from "react";
import { SEAL_ASCII } from "./sealAscii";

const GLYPHS = "@%#*+=-:.01x$&";
const LINES = SEAL_ASCII.split("\n");
const CELLS = LINES.flatMap((line, y) =>
  [...line].map((ch, x) => ({ x, y, ch })).filter((c) => c.ch !== " "),
);
const ROWS = LINES.length;

function render(revealRow: number, noise: number): string {
  return LINES.map((line, y) => {
    if (y > revealRow + 3) return "";
    return [...line]
      .map((ch) => {
        if (ch === " ") return " ";
        if (y > revealRow) return Math.random() < 0.5 ? GLYPHS[(Math.random() * GLYPHS.length) | 0] : " ";
        if (ch !== "·" && Math.random() < noise) return GLYPHS[(Math.random() * GLYPHS.length) | 0];
        return ch;
      })
      .join("");
  }).join("\n");
}

/** The Aquila seal as ASCII: types itself in, then flickers and leans toward the pointer. */
export function AsciiSeal() {
  const [text, setText] = useState(SEAL_ASCII);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let row = -4;
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 45) return;
      last = t;
      if (row < ROWS + 3) {
        row += 1;
        setText(render(row, 0.04));
      } else {
        // settled: a few cells shimmer
        setText(render(ROWS, 0.012));
      }
    };
    const el = wrap.current;
    // Type the seal in when it scrolls into view.
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.25 });
    if (el) {
      setText(render(-4, 0));
      io.observe(el);
    }

    const hero = el?.closest("[data-seal-area]") as HTMLElement | null;
    let tx = 0, ty = 0, cx = 0, cy = 0, move = 0;
    const onMove = (e: PointerEvent) => {
      const r = hero!.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const ease = () => {
      move = requestAnimationFrame(ease);
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      if (el) el.style.transform = `perspective(900px) rotateY(${cx * 6}deg) rotateX(${-cy * 5}deg) translate(${cx * 8}px, ${cy * 6}px)`;
    };
    hero?.addEventListener("pointermove", onMove);
    move = requestAnimationFrame(ease);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(move);
      hero?.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div ref={wrap} className="aq-ascii" role="img" aria-label={`Aquila seal: an eagle around the letters AQ, drawn in ${CELLS.length} characters`}>
      <pre aria-hidden="true">{text}</pre>
      <span className="aq-ascii-scan" aria-hidden="true" />
    </div>
  );
}
