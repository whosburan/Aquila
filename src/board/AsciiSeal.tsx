"use client";

import { useEffect, useRef, useState } from "react";
import { SEAL_ASCII } from "./sealAscii";

const RAMP = ".:-=+*";
const LINES = SEAL_ASCII.split("\n");
const CELLS = LINES.flatMap((line, y) =>
  [...line].map((ch, x) => ({ x, y, ch })).filter((c) => c.ch !== " "),
);

// A slow shimmer: a few glyphs step one shade up or down, so the shape never breaks.
function shimmer(share: number): string {
  const rows = LINES.map((line) => [...line]);
  for (const c of CELLS) {
    if (Math.random() >= share) continue;
    const i = RAMP.indexOf(c.ch);
    if (i < 0) continue;
    rows[c.y][c.x] = RAMP[Math.max(0, Math.min(RAMP.length - 1, i + (Math.random() < 0.5 ? -1 : 1)))];
  }
  return rows.map((r) => r.join("")).join("\n");
}

/** The Aquila seal as ASCII, for behind the hero text: drawn in full at once, shimmers slowly and leans toward the pointer. */
export function AsciiSeal() {
  const [text, setText] = useState(SEAL_ASCII);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = wrap.current;
    const timer = window.setInterval(() => setText(shimmer(0.015)), 700);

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
      if (el) el.style.transform = `perspective(900px) rotateY(${cx * 3}deg) rotateX(${-cy * 2.5}deg) translate(${cx * 5}px, ${cy * 4}px)`;
    };
    hero?.addEventListener("pointermove", onMove);
    move = requestAnimationFrame(ease);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(move);
      hero?.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div ref={wrap} className="aq-ascii" role="img" aria-label={`Aquila seal: an eagle around the letters AQ, drawn in ${CELLS.length} characters`}>
      <pre aria-hidden="true">{text}</pre>
    </div>
  );
}
