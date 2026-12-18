"use client";

import { useEffect } from "react";

export default function PrintButton() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.print();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <button type="button" className="aq-print-btn" onClick={() => window.print()}>
      Print
    </button>
  );
}
