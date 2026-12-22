"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { useAct, type HostAuth } from "@/components/engine/client";
import { mmss, useCountdown } from "@/components/engine/useCountdown";
import { api } from "@/convex/_generated/api";
import { RACE_SECONDS, TEAMS } from "@/shared/network";

const net = api.activities.trainTheNetwork;
type Step = "ready" | "alone" | "race" | "raced" | "machine" | "fresh";

const SAY: Record<Step, string> = {
  ready: "Start the race, or let everyone try all five sliders alone first.",
  alone: "Everyone is trying all five sliders on their own. Scores stay on their phones.",
  race: "Each student moves one slider. The lines on the projector fall as teams get less wrong.",
  raced: "The race is over. Next, the machine trains the same network from the same start.",
  machine: "The machine takes 300 small steps in about 15 seconds. Then try both on new emails.",
  fresh: "These emails weren't in the training set. You can stop here or race again.",
};

export function NetHost({ auth }: { auth: HostAuth }) {
  const data = useQuery(net.host, auth);
  const view = useQuery(net.screen, { code: auth.code });
  const go = useMutation(net.go);
  const race = useMutation(net.race);
  const stop = useMutation(net.stop);
  const [seconds, setSeconds] = useState(90);
  const { act, busy, error } = useAct();
  if (!data || !view) return null;
  const phase = data.phase as Step;
  const { run } = view;
  const move = (label: string, to: "ready" | "alone" | "machine" | "fresh", primary = false) => (
    <button className={`btn${primary ? " primary" : ""}`} disabled={busy} onClick={() => void act(() => go({ ...auth, to }))}>{label}</button>
  );
  const last = run?.points.at(-1);
  return (
    <section className="stack">
      <h1>Train the Network</h1>
      <p>{SAY[phase]}</p>
      <div className="actions">
        {phase === "race" && run && (
          <>
            <Left endsAt={run.endsAt} />
            <button className="btn primary" disabled={busy} onClick={() => void act(() => stop(auth))}>Stop now</button>
          </>
        )}
        {phase === "raced" && move("Let the machine try", "machine", true)}
        {phase === "machine" && move("Try the new emails", "fresh", true)}
        {phase !== "race" && (
          <button className={`btn${phase === "ready" || phase === "alone" ? " primary" : ""}`} disabled={busy} onClick={() => void act(() => race({ ...auth, seconds }))}>
            {run ? "Race again" : "Start the team race"}
          </button>
        )}
        {phase === "ready" && move("Warm up alone first", "alone")}
        {phase !== "race" && phase !== "ready" && move("Back to the start", "ready")}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {phase !== "race" && (
        <fieldset className="sureness lengths">
          <legend>Race length</legend>
          {RACE_SECONDS.map((s) => (
            <label key={s}>
              <input type="radio" name="seconds" checked={seconds === s} onChange={() => setSeconds(s)} />
              <span>{s} seconds</span>
            </label>
          ))}
        </fieldset>
      )}
      {data.tries && (
        <p>
          <strong className="mono">{data.tries.count}</strong> scored so far.{" "}
          {data.tries.spread
            ? `Half the room is between ${data.tries.spread.low} and ${data.tries.spread.high} right out of 20. The middle is ${data.tries.spread.middle}.`
            : "You'll see the spread once 8 students have a score."}
        </p>
      )}
      {run && last && (
        <table className="team-table">
          <thead><tr><th>Team</th><th>How wrong</th></tr></thead>
          <tbody>
            {last.errors.map((e, i) => <tr key={TEAMS[i]}><td>{TEAMS[i]}</td><td className="mono">{Math.round(e)}</td></tr>)}
          </tbody>
        </table>
      )}
      {run && <p className="hint">0 is perfect. 100 is what you get by guessing.</p>}
    </section>
  );
}

function Left({ endsAt }: { endsAt: number }) {
  const left = useCountdown(endsAt);
  return left === null ? null : <span className="clock mono" role="timer">{mmss(left)}</span>;
}
