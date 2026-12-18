"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type Sel =
  | { kind: "wallet" | "flow" | "post" | "hit" | "subject"; id: string }
  | null;

type SelectionApi = {
  sel: Sel;
  setSel: (s: Sel) => void;
};

const SelectionContext = createContext<SelectionApi | null>(null);

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [sel, setSelState] = useState<Sel>(null);
  const setSel = useCallback((next: Sel) => {
    setSelState(next);
  }, []);
  const value = useMemo(() => ({ sel, setSel }), [sel, setSel]);

  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function useSelection(): SelectionApi {
  const value = useContext(SelectionContext);
  if (!value) {
    throw new Error("useSelection must be used within SelectionProvider");
  }
  return value;
}
