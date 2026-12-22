"use client";

import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, useAct, type StudentAuth } from "@/components/engine/client";
import { MiddleLine, ScoreCard } from "@/components/engine/ScoreCard";
import { mmss, useCountdown } from "@/components/engine/useCountdown";
import { CLUES, TRAINING } from "@/content/emails";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { START, TEAMS } from "@/shared/network";
import { ClueSlider } from "./ClueSlider";

const net = api.activities.trainTheNetwork;
/** A slider sends its position at most this often, however fast a thumb moves. */
const SEND_MS = 300;

export function NetPhone({ auth }: { auth: StudentAuth }) {
  const data = useQuery(net.phone, auth);
  if (data === undefined) return null;
  if (data.phase === "alone") return <Alone auth={auth} />;
  if (!data.run) return <h1>Look up. You&apos;ll get a slider soon.</h1>;
  if (data.phase === "race") return <Race key={data.run.id} auth={auth} run={data.run} />;
  const { team, error } = data.run;
  return (
    <div className="stack">
      <h1>{data.phase === "raced" ? "Time. Look up." : "Look up."}</h1>
      {team !== null && error !== null && (
        <p>The {TEAMS[team]} finished at <strong className="mono">{Math.round(error)}</strong>. Lower is better, and 100 is guessing.</p>
      )}
    </div>
  );
}

type Run = { id: Id<"netRuns">; endsAt: number; team: number | null; sliders: { weight: number; value: number; active: boolean }[] };

function Race({ auth, run }: { auth: StudentAuth; run: Run }) {
  const sit = useMutation(net.sit);
  const { team } = run;
  const { code, token } = auth;
  const place = useQuery(net.place, team === null ? { ...auth, runId: run.id } : "skip");
  const asked = useRef(false);
  // Someone who joins late gets a slider right away.
  useEffect(() => {
    if (team !== null || !place || asked.current) return;
    asked.current = true;
    void sit({ code, token, runId: run.id, ...place }).catch(console.error);
  }, [team, place, sit, code, token, run.id]);
  if (team === null) return <h1>Finding you a team…</h1>;
  return <Team auth={auth} run={run} team={team} />;
}

function Team({ auth, run, team }: { auth: StudentAuth; run: Run; team: number }) {
  const shared = useQuery(net.team, { code: auth.code, runId: run.id, team });
  const cover = useMutation(net.cover);
  const left = useCountdown(run.endsAt);
  const { act, busy, error } = useAct();
  const mine = run.sliders.map((s) => s.weight);
  const open = shared?.unattended.filter((w) => !mine.includes(w)) ?? [];
  return (
    <div className="stack">
      <div className="team-top">
        <h1>{TEAMS[team]}</h1>
        {left !== null && <span className="clock mono" role="timer">{mmss(left)}</span>}
      </div>
      <p className="team-error">
        <strong className="mono">{shared ? Math.round(shared.error) : "…"}</strong>
        <span>How wrong your team is.<br />Get it as low as you can.</span>
      </p>
      {run.sliders.map((s) => {
        const others = shared?.shared.includes(s.weight);
        // Someone who was gone comes back to where the team has the slider now.
        const now = s.active ? s.value : shared?.weights[s.weight] ?? s.value;
        return (
          <div key={`${s.weight}${s.active}`} className="stack tight">
            <LiveSlider auth={auth} runId={run.id} weight={s.weight} start={now} />
            {others && <p className="hint">You share this clue. The network uses the average.</p>}
          </div>
        );
      })}
      {open.map((weight) => (
        <div key={weight} className="callout stack tight">
          <p>Nobody is moving <strong>{CLUES[weight]}</strong>.</p>
          <button className="btn small" disabled={busy} onClick={() => void act(() => cover({ ...auth, runId: run.id, weight }))}>Take it</button>
        </div>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

/** Follows the thumb at once, and tells the server a few times a second. The last position always goes. */
function LiveSlider({ auth, runId, weight, start }: { auth: StudentAuth; runId: Id<"netRuns">; weight: number; start: number }) {
  const move = useMutation(net.move);
  const [value, setValue] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { code, token } = auth;

  const flush = useCallback(function flush() {
    timer.current = null;
    if (pending.current === null) return;
    const value = pending.current;
    pending.current = null;
    move({ code, token, runId, weight, value }).then(() => setError(null), (e) => setError(errorMessage(e)));
    timer.current = setTimeout(flush, SEND_MS);
  }, [move, code, token, runId, weight]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (pending.current !== null) void move({ code, token, runId, weight, value: pending.current }).catch(() => {});
  }, [move, code, token, runId, weight]);

  return (
    <>
      <ClueSlider
        big
        weight={weight}
        value={value}
        onChange={(v) => {
          setValue(v);
          pending.current = v;
          if (!timer.current) flush();
        }}
      />
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

// ─── Warm-up ────────────────────────────────────────────────────────────────

function Alone({ auth }: { auth: StudentAuth }) {
  const score = useMutation(net.score);
  const mine = useQuery(net.myTry, auth);
  const [weights, setWeights] = useState(START);
  const card = useRef<HTMLDivElement>(null);
  const { act, busy, error } = useAct();
  return (
    <div className="stack">
      <h1>How much should each clue count?</h1>
      <div className="clues">
        {weights.map((w, i) => <ClueSlider key={CLUES[i]} weight={i} value={w} onChange={(v) => setWeights((all) => all.map((x, j) => (j === i ? v : x)))} />)}
      </div>
      <button className="btn primary big" disabled={busy} onClick={() => void act(() => score({ ...auth, weights })).then((ok) => ok && card.current?.scrollIntoView({ block: "center" }))}>Score it on {TRAINING.length} emails</button>
      {error && <p className="error" role="alert">{error}</p>}
      {mine && (
        <div aria-live="polite" ref={card}>
          <ScoreCard label="Emails you got right" score={mine.score} outOf={TRAINING.length} last={mine.last} Middle={() => <Middle auth={auth} />} />
        </div>
      )}
    </div>
  );
}

function Middle({ auth }: { auth: StudentAuth }) {
  return <MiddleLine middle={useQuery(net.middle, auth)} />;
}
