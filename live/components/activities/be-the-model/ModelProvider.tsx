"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MODEL, type ModelResult } from "@/shared/modelResult";
import type { FromWorker, ToWorker } from "./model.worker";

type Status = "off" | "loading" | "ready" | "failed";
type LiveModel = {
  status: Status;
  fraction: number;
  load: () => void;
  run: (text: string) => Promise<ModelResult | null>;
};

const Context = createContext<LiveModel | null>(null);
const LOADED_BEFORE = "lab-live:model-downloaded";

/** Runs a small open language model inside the host's browser. No key, no server, no cost. */
export function ModelProvider({ children }: { children: ReactNode }) {
  const worker = useRef<Worker | null>(null);
  const waiting = useRef(new Map<number, (r: ModelResult | null) => void>());
  const nextId = useRef(0);
  const [status, setStatus] = useState<Status>("off");
  const [fraction, setFraction] = useState(0);

  const load = useCallback(() => {
    worker.current?.terminate();
    const w = new Worker(new URL("./model.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    setStatus("loading");
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === "progress") setFraction(data.fraction);
      if (data.type === "failed") setStatus("failed");
      if (data.type === "ready") {
        setStatus("ready");
        localStorage.setItem(LOADED_BEFORE, MODEL.revision);
      }
      if (data.type === "result") {
        waiting.current.get(data.id)?.(data.result && { model: MODEL.name, source: "live", ...data.result });
        waiting.current.delete(data.id);
      }
    };
    w.onerror = () => setStatus("failed");
    w.postMessage({ type: "load" } satisfies ToWorker);
  }, []);

  // Once downloaded, the browser keeps the files, so loading again is quick and works offline.
  useEffect(() => {
    if (localStorage.getItem(LOADED_BEFORE) === MODEL.revision) load();
    return () => worker.current?.terminate();
  }, [load]);

  const run = useCallback(
    (text: string) =>
      new Promise<ModelResult | null>((resolve) => {
        const id = nextId.current++;
        waiting.current.set(id, resolve);
        worker.current?.postMessage({ type: "run", id, text } satisfies ToWorker);
      }),
    [],
  );

  const value = useMemo(() => ({ status, fraction, load, run }), [status, fraction, load, run]);
  return <Context value={value}>{children}</Context>;
}

export function useLiveModel(): LiveModel {
  const model = useContext(Context);
  if (!model) throw new Error("useLiveModel needs a ModelProvider");
  return model;
}
