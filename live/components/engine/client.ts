"use client";

import { ConvexError } from "convex/values";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type HostAuth = { code: string; hostKey: string };
export type StudentAuth = { code: string; token: string };

export function randomKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const hostKeyName = (code: string) => `lab-live:host:${code}`;
export const tokenName = (code: string) => `lab-live:student:${code}`;

const CHANGED = "lab-live:storage";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function store(name: string, value: string | null) {
  if (value === null) localStorage.removeItem(name);
  else localStorage.setItem(name, value);
  window.dispatchEvent(new Event(CHANGED));
}

/** Reads localStorage after hydration. `undefined` means not read yet. */
export function useStored(name: string): string | null | undefined {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(name), () => undefined);
}

export function errorMessage(error: unknown): string {
  if (error instanceof ConvexError) return (error.data as { message: string }).message;
  return "Something went wrong.";
}

/** Runs an action, tracks whether it's busy, and keeps the last error for display. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = useCallback(async (run: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      return true;
    } catch (e) {
      console.error(e);
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(timer);
  }, [error]);
  return { act, busy, error };
}
