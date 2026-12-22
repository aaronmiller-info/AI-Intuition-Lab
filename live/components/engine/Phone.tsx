"use client";

import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useEffect } from "react";
import { viewsFor } from "@/components/activities/registry";
import { StudentBar } from "./StudentBar";
import { api } from "@/convex/_generated/api";
import { randomKey, store, tokenName, useStored, type StudentAuth } from "./client";

const HEARTBEAT_MS = 5_000;

/** A phone's identity is a random token in its own storage. No account and no name. */
function usePhone(code: string): StudentAuth | null {
  const stored = useStored(tokenName(code));
  useEffect(() => {
    if (stored === null) store(tokenName(code), randomKey());
  }, [stored, code]);
  return stored ? { code, token: stored } : null;
}

function usePresence(auth: StudentAuth | null, joined: boolean) {
  const heartbeat = useMutation(api.rooms.heartbeat);
  const leave = useMutation(api.rooms.leave);
  const { code, token } = auth ?? {};
  useEffect(() => {
    if (!code || !token || !joined) return;
    const sessionId = randomKey();
    let sessionToken: string | null = null;
    const beat = () => {
      if (document.visibilityState === "hidden") return;
      heartbeat({ code, token, sessionId })
        .then((r) => (sessionToken = r.sessionToken))
        .catch(() => {}); // The room may have ended. The page shows that by itself.
    };
    beat();
    const timer = setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
      if (sessionToken) void leave({ sessionToken });
    };
  }, [code, token, joined, heartbeat, leave]);
}

export function Phone({ code }: { code: string }) {
  const room = useQuery(api.rooms.view, { code });
  const auth = usePhone(code);
  const me = useQuery(api.rooms.me, auth && room ? auth : "skip");
  const join = useMutation(api.rooms.join);
  usePresence(auth, !!me);
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();

  if (room === null) {
    return (
      <main className="phone">
        <h1>No room {code}</h1>
        <p>It may have ended. Check the code on the screen.</p>
        <Link className="btn" href="/">Enter a code</Link>
      </main>
    );
  }
  if (!room || !auth || me === undefined) return <main className="phone" aria-busy="true" />;
  if (me === null) {
    return (
      <main className="phone">
        <div className="stack">
          <p className="eyebrow">Room {code}</p>
          <h1>Ready to join?</h1>
          <p>You&apos;ll get a random nickname. We don&apos;t ask who you are.</p>
          <p className="callout">Please don&apos;t type names or personal details, yours or anyone else&apos;s.</p>
          <button className="btn primary big" onClick={() => void join(auth)}>Join</button>
        </div>
      </main>
    );
  }

  const views = viewsFor(room.activity);
  return (
    <main className="phone">
      <header className="phone-top">
        <span>You are <strong>{me.nickname}</strong></span>
        <span className="mono">{code}</span>
      </header>
      {hasEverConnected && !isWebSocketConnected && (
        <p className="offline" role="status">Reconnecting. Your answer is safe.</p>
      )}
      <StudentBar auth={auth}>
        {views ? <views.Phone auth={auth} /> : <h1>You&apos;re in. Look up.</h1>}
      </StudentBar>
    </main>
  );
}
