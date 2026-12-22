"use client";

import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";
import { hostKeyName, randomKey, store, useAct, useStored } from "./client";

const PASSCODE = "lab-live:passcode";

export function OpenRoom() {
  const router = useRouter();
  const create = useMutation(api.rooms.create);
  const saved = useStored(PASSCODE);
  const { act, busy, error } = useAct();

  // `npm run class` opens this page with the passcode after the #, which browsers never send over the network.
  useEffect(() => {
    const given = location.hash.match(/^#passcode=(\w+)$/)?.[1];
    if (!given) return;
    store(PASSCODE, given);
    history.replaceState(null, "", location.pathname);
  }, []);

  return (
    <main className="phone">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const typed = new FormData(e.currentTarget).get("passcode");
          const passcode = String(typed ?? saved ?? "");
          void act(async () => {
            const hostKey = randomKey();
            const { code } = await create({ hostKey, passcode });
            store(PASSCODE, passcode);
            store(hostKeyName(code), hostKey);
            router.push(`/host/${code}`);
          });
        }}
      >
        <h1>Open a room</h1>
        <p>Only this browser will be able to run it.</p>
        {(saved === null || error) && (
          <>
            <label htmlFor="passcode">Teacher passcode</label>
            <input
              id="passcode"
              type="password"
              name="passcode"
              className="field"
              required
            />
          </>
        )}
        <button className="btn primary big" disabled={busy || saved === undefined}>Open a room</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </main>
  );
}
