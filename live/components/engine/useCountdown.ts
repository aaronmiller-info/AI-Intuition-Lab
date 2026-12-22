"use client";

import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";

/** How far this device's clock is from the server's. Phones are often off by a few seconds. */
let offset: Promise<number> | null = null;

/** Seconds left until `endsAt` on the server's clock. Null until the clocks are compared. */
export function useCountdown(endsAt: number): number | null {
  const clock = useMutation(api.rooms.clock);
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    let stopped = false;
    offset ??= (async () => {
      const sent = Date.now();
      const server = await clock();
      return server - (sent + Date.now()) / 2;
    })();
    void offset.then((ms) => {
      if (stopped) return;
      const tick = () => setLeft(Math.max(0, Math.ceil((endsAt - Date.now() - ms) / 1000)));
      tick();
      timer = setInterval(tick, 200);
    });
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [endsAt, clock]);
  return left;
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
