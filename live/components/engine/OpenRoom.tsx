"use client";

import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { hostKeyName, randomKey, store, useAct } from "./client";

export function OpenRoom() {
  const router = useRouter();
  const create = useMutation(api.rooms.create);
  const needsPasscode = useQuery(api.rooms.needsPasscode);
  const [passcode, setPasscode] = useState("");
  const { act, busy, error } = useAct();

  return (
    <main className="phone">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            const hostKey = randomKey();
            const { code } = await create({ hostKey, passcode: passcode || undefined });
            store(hostKeyName(code), hostKey);
            router.push(`/host/${code}`);
          });
        }}
      >
        <h1>Open a room</h1>
        <p>Only this browser will be able to run it.</p>
        {needsPasscode && (
          <>
            <label htmlFor="passcode">Teacher passcode</label>
            <input
              id="passcode"
              type="password"
              className="field"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
            />
          </>
        )}
        <button className="btn primary big" disabled={busy || needsPasscode === undefined}>Open a room</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </main>
  );
}
