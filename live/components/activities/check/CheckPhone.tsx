"use client";

import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAct, type StudentAuth } from "@/components/engine/client";
import { mmss, useCountdown } from "@/components/engine/useCountdown";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MAX_ANSWER, SURENESS, type Sureness } from "@/shared/check";

const check = api.activities.check;

export function CheckPhone({ auth }: { auth: StudentAuth }) {
  const data = useQuery(check.phone, auth);
  if (data === undefined) return null;
  if (!data || data.phase === "choosing") return <h1>Look up. A question is coming.</h1>;
  if (data.phase === "answering") return <Answer key={data.runId} auth={auth} {...data} />;
  return (
    <div className="stack">
      <h1>{data.mine ? "Thanks. Look up." : "Time's up. Look up."}</h1>
      {data.mine && <p className="said">{data.mine.text}</p>}
    </div>
  );
}

type Draft = { text: string; sureness: Sureness | null };

/** Keeps a half-written answer if the phone reloads the page. */
function useDraft(runId: string, first: Draft) {
  const name = `lab-live:draft:${runId}`;
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(name) ?? "") as Draft;
    } catch {
      return first;
    }
  });
  const change = (next: Partial<Draft>) =>
    setDraft((d) => {
      const all = { ...d, ...next };
      sessionStorage.setItem(name, JSON.stringify(all));
      return all;
    });
  return [draft, change] as const;
}

function Answer({ auth, runId, prompt, endsAt, again, mine }: {
  auth: StudentAuth;
  runId: Id<"checkRuns">;
  prompt: string;
  endsAt: number;
  again: boolean;
  mine: Draft | null;
}) {
  const submit = useMutation(check.submit);
  const left = useCountdown(endsAt);
  const [draft, change] = useDraft(runId, mine ?? { text: "", sureness: null });
  const [editing, setEditing] = useState(!mine);
  const { act, busy, error } = useAct();
  const typed = draft.text.trim();
  const same = mine?.text === typed && mine.sureness === draft.sureness;

  const send = useCallback(
    () => void act(() => submit({ ...auth, runId, ...draft })).then((ok) => ok && setEditing(false)),
    [act, submit, auth, runId, draft],
  );

  // When the clock runs out, whatever is typed goes in, so nobody loses an answer to a slow thumb.
  const sentAtZero = useRef(false);
  useEffect(() => {
    if (left === null || left > 0) sentAtZero.current = false;
    else if (!sentAtZero.current && editing && typed && !same) {
      sentAtZero.current = true;
      send();
    }
  }, [left, editing, typed, same, send]);

  if (mine && !editing) {
    return (
      <div className="stack">
        <p className="phone-question">{prompt}</p>
        <h1>Sent.</h1>
        <p className="said">{mine.text}</p>
        <button className="btn" onClick={() => setEditing(true)}>Change it</button>
      </div>
    );
  }
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (typed && draft.sureness) send(); }}>
      <p className="phone-question" id="prompt">{prompt}</p>
      {again && <p className="hint">Same question again. Answer it the way you&apos;d say it now.</p>}
      <textarea
        className="field small"
        rows={3}
        maxLength={MAX_ANSWER}
        placeholder="A sentence or two"
        aria-labelledby="prompt"
        value={draft.text}
        onChange={(e) => change({ text: e.target.value })}
      />
      <fieldset className="sureness">
        <legend>How well do you get this?</legend>
        {SURENESS.map((s) => (
          <label key={s.value}>
            <input type="radio" name="sureness" checked={draft.sureness === s.value} onChange={() => change({ sureness: s.value })} />
            <span>{s.label}</span>
          </label>
        ))}
      </fieldset>
      <button className="btn primary big" disabled={busy || !typed || !draft.sureness}>
        {busy ? "Sending…" : "Send"}
        {left !== null && <span className="send-clock mono" role="timer">{mmss(left)}</span>}
      </button>
      <p className={error ? "error" : "hint"} role="status">
        {error ?? "This isn't graded. It shows what to go over next."}
      </p>
    </form>
  );
}
