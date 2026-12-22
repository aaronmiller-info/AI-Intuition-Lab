"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ModelProvider } from "@/components/activities/be-the-model/ModelProvider";
import { ACTIVITY_VIEWS, viewsFor } from "@/components/activities/registry";
import { api } from "@/convex/_generated/api";
import { HostRail } from "./HostRail";
import { hostKeyName, store, useAct, useStored, type HostAuth } from "./client";

export function Host({ code }: { code: string }) {
  const hostKey = useStored(hostKeyName(code));
  const access = useQuery(api.rooms.amHost, hostKey ? { code, hostKey } : "skip");
  if (hostKey === undefined || (hostKey && access === undefined)) return <main className="host" aria-busy="true" />;
  if (!hostKey || !access?.host) {
    return (
      <main className="notice">
        <h1>{access && !access.exists ? "This room has ended." : "This browser isn't the host."}</h1>
        <Link className="btn" href="/host">Open a new room</Link>
      </main>
    );
  }
  return (
    <ModelProvider>
      <HostRoom auth={{ code, hostKey }} />
    </ModelProvider>
  );
}

function HostRoom({ auth }: { auth: HostAuth }) {
  const { code } = auth;
  const room = useQuery(api.rooms.view, { code });
  const here = useQuery(api.rooms.headcount, { code });
  const show = useMutation(api.rooms.showActivity);
  const { act, error } = useAct();
  if (!room) return <main className="host" />;
  const views = viewsFor(room.activity);
  return (
    <main className="host">
      <header className="host-top">
        <span className="room-code mono">{code}</span>
        <span className="here"><strong>{here ?? 0}</strong> here</span>
        <nav aria-label="On the projector">
          <button aria-pressed={!views} onClick={() => void act(() => show({ ...auth, activity: null }))}>
            Join screen
          </button>
          {ACTIVITY_VIEWS.map((a) => (
            <button
              key={a.id}
              aria-pressed={a.id === room.activity}
              onClick={() => void act(() => show({ ...auth, activity: a.id }))}
            >
              {a.name}
            </button>
          ))}
        </nav>
        <a className="btn" href={`/screen/${code}`} target="lab-live-screen">Projector window</a>
        <EndRoom auth={auth} />
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="host-columns">
      {views ? (
        <views.Host auth={auth} />
      ) : (
        <section className="stack">
          <h1>Students can join now</h1>
          <p>Open the projector window, drag it to the projector, and make it full screen. Keep this window to yourself.</p>
        </section>
      )}
      <HostRail auth={auth} />
      </div>
    </main>
  );
}

function EndRoom({ auth }: { auth: HostAuth }) {
  const router = useRouter();
  const deleteRoom = useMutation(api.rooms.deleteRoom);
  const [asking, setAsking] = useState(false);
  const { act, busy, error } = useAct();
  if (!asking) return <button className="btn" onClick={() => setAsking(true)}>End and delete</button>;
  return (
    <span className="confirm" role="group" aria-label="Delete this room?">
      {error ?? "Delete everything students typed?"}
      <button
        className="btn danger"
        disabled={busy}
        onClick={() =>
          void act(async () => {
            await deleteRoom(auth);
            store(hostKeyName(auth.code), null);
            router.push("/host");
          })
        }
      >
        Delete
      </button>
      <button className="btn" onClick={() => setAsking(false)}>Keep</button>
    </span>
  );
}
