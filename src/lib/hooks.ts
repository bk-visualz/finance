"use client";

import { useEffect, useState } from "react";
import { latestDataMonth, type FinanceIndex } from "./finance";

/** the "View from" month, shared across pages and remembered between visits */
export function useViewFrom(ix: FinanceIndex) {
  const def = `${latestDataMonth(ix).slice(0, 4)}-01`;
  const [from, setFrom] = useState(def);
  useEffect(() => {
    try {
      const v = localStorage.getItem("viewFrom");
      if (v && /^\d{4}-\d{2}$/.test(v)) setFrom(v);
    } catch {}
  }, []);
  const set = (m: string) => {
    setFrom(m);
    try {
      localStorage.setItem("viewFrom", m);
    } catch {}
  };
  return [from, set] as const;
}

export const EXPENSE_RAMP = ["#d3123f", "#f0325a", "#f56a87", "#f89bb0", "#fbc6d2"];
