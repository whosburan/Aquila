"use client";

import { useState, type MouseEvent } from "react";

export function Hero() {
  const [shift, setShift] = useState({ x: 0, y: 0 });

  function onMove(event: MouseEvent<HTMLElement>) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = (event.clientX - rect.left) / rect.width - 0.5;
    const dy = (event.clientY - rect.top) / rect.height - 0.5;
    setShift({ x: Math.max(-12, Math.min(12, dx * 24)), y: Math.max(-12, Math.min(12, dy * 24)) });
  }

  return (
    <section className="aq-stage" onMouseMove={onMove} onMouseLeave={() => setShift({ x: 0, y: 0 })}>
      <svg
        className="aq-hero-mark"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 240 200"
        fill="none"
        aria-hidden="true"
        style={{ transform: `translate(calc(-50% + ${shift.x}px), calc(-50% + ${shift.y}px))` }}
      >
        <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
          <path d="M34 42c32-26 86-34 128-12" />
          <path d="M26 60c38-30 98-38 140-10" />
          <path d="M30 78c40-26 100-30 132 0" />
          <path d="M42 96c34-18 82-16 112 10" />
          <path d="M148 78c10-18 8-32-4-40" />
          <path d="M78 108c22 12 48 24 74 18" />
          <path d="M156 114c12-8 26-8 34-2 7 5 9 11 5 16" />
          <path d="M190 118l18 7-20 7" />
          <path d="M84 114c-18 8-40 24-56 32" />
          <path d="M82 126c-22 12-48 32-62 46" />
          <path d="M78 138c-14 16-28 40-30 56" />
          <path d="M168 132c10 18 20 32 14 46" />
          <path d="M176 174l-10 16" />
          <path d="M184 176l8 18" />
          <path d="M170 178l-4 14" />
        </g>
        <circle className="aq-node" cx="86" cy="118" r="3.2" />
        <circle className="aq-node" cx="148" cy="96" r="3.2" />
        <circle className="aq-node" cx="172" cy="112" r="3.2" />
      </svg>
      <h1 className="aq-hero-title">Follow the money.</h1>
    </section>
  );
}
