"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAct, type HostAuth } from "./client";

const back = api.backchannel;
type Question = { id: Id<"questions">; text: string; votes: number; status: string };

/** Who's lost and what they're asking. Only the host sees this, during every activity. */
export function HostRail({ auth }: { auth: HostAuth }) {
  const data = useQuery(back.host, auth);
  const setStatus = useMutation(back.setStatus);
  const setAutoAllow = useMutation(back.setAutoAllow);
  const clearLost = useMutation(back.clearLost);
  const { act, error } = useAct();
  if (!data) return <aside className="rail" />;

  const item = (q: Question, buttons: ["open" | "answered" | "private", string][]) => (
    <li key={q.id}>
      <span>{q.text}</span>
      <span className="rail-buttons">
        {q.status === "open" && <strong className="mono" title="Students with this question">▲ {q.votes}</strong>}
        {buttons.map(([status, label]) => (
          <button key={status} className="btn small" onClick={() => void act(() => setStatus({ ...auth, questionId: q.id, status }))}>{label}</button>
        ))}
      </span>
    </li>
  );

  return (
    <aside className="rail" aria-label="Lost and questions">
      <p className={`lost${data.lost ? " some" : ""}`}>
        <strong className="mono">{data.lost}</strong> lost
        {data.lost > 0 && <button className="btn small" onClick={() => void act(() => clearLost(auth))}>Reset</button>}
      </p>
      <h2>Questions</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {data.open.length + data.waiting.length === 0 && <p className="hint">None yet.</p>}
      <ul className="questions">{data.open.map((q) => item(q, [["answered", "Answered"]]))}</ul>
      {data.waiting.length > 0 && (
        <>
          <h3>Only you can see these</h3>
          <ul className="questions">
            {data.waiting.map((q) => item(q, [["open", "Show students"], ["answered", "Answered"], ["private", "Keep private"]]))}
          </ul>
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={data.autoAllow} onChange={(e) => void act(() => setAutoAllow({ ...auth, on: e.target.checked }))} />
        Show new questions to students right away
      </label>
      {data.closed.length > 0 && (
        <details>
          <summary>{data.closed.length} done</summary>
          <ul className="questions">{data.closed.map((q) => item(q, [["open", "Bring back"]]))}</ul>
        </details>
      )}
    </aside>
  );
}
