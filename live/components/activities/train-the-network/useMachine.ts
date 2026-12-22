"use client";

import { useEffect, useMemo, useState } from "react";
import { howWrong, MACHINE_STEPS, trainMachine } from "@/shared/network";

const SHOW_MS = 15_000;

/**
 * Trains the network with gradient descent, here in the browser. The training
 * itself takes a few milliseconds, so the steps play back slowly enough to watch.
 */
export function useMachine(playing: boolean, finished = false) {
  const path = useMemo(() => trainMachine(), []);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!playing || finished) return;
    const start = performance.now();
    // Early steps matter most, so they get more of the time.
    const timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / SHOW_MS);
      setStep(Math.round(MACHINE_STEPS * t * t));
      if (t === 1) clearInterval(timer);
    }, 60);
    return () => clearInterval(timer);
  }, [playing, finished]);
  const at = finished ? MACHINE_STEPS : playing ? step : 0;
  return {
    step: at,
    done: at === MACHINE_STEPS,
    weights: path[at]!,
    points: path.slice(0, at + 1).map((w, i) => ({ x: i / MACHINE_STEPS, error: howWrong(w) })),
  };
}
