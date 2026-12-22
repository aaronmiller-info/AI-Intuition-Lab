"use client";

import { useMutation, useQuery } from "convex/react";
import { useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { MAX_QUESTION } from "@/shared/check";
import { useAct, type StudentAuth } from "./client";

const back = api.backchannel;

/** "I'm lost" and questions, at the bottom of every phone during every activity. */
export function StudentBar({ auth, children }: { auth: StudentAuth; children: ReactNode }) {
  const data = useQuery(back.phone, auth);
  const setLost = useMutation(back.setLost);
  const [open, setOpen] = useState(false);
  const { act, error } = useAct();
  const lost = data?.lost ?? false;
  const count = data?.questions.filter((q) => !q.answered).length ?? 0;
  return (
    <>
      {/* Kept on the page while questions are open, so a half-typed answer isn't lost. */}
      <div className="phone-main" hidden={open}>{children}</div>
      {open && data && <Questions auth={auth} data={data} />}
      {error && <p className="error" role="alert">{error}</p>}
      <nav className="student-bar" aria-label="Help">
        <button aria-pressed={lost} disabled={!data} onClick={() => void act(() => setLost({ ...auth, lost: !lost }))}>
          {lost ? "I'm lost ✓" : "I'm lost"}
        </button>
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Back" : `Questions${count ? ` (${count})` : ""}`}
        </button>
      </nav>
    </>
  );
}

function Questions({ auth, data }: { auth: StudentAuth; data: NonNullable<typeof back.phone._returnType> }) {
  const ask = useMutation(back.ask);
  const vote = useMutation(back.vote);
  const [text, setText] = useState("");
  const { act, busy, error } = useAct();
  return (
    <section className="stack">
      <h1>Questions</h1>
      <form
        className="stack tight"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void act(() => ask({ ...auth, text })).then((ok) => ok && setText(""));
        }}
      >
        <label htmlFor="question">Ask one</label>
        <textarea id="question" className="field small" rows={2} maxLength={MAX_QUESTION} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn primary" disabled={busy || !text.trim()}>{busy ? "Sending…" : "Send"}</button>
        <p className={error ? "error" : "hint"} role="status">{error ?? "Nobody sees your nickname with it."}</p>
      </form>
      {data.onlyMine.length > 0 && (
        <ul className="questions">
          {data.onlyMine.map((q) => <li key={q.id}><span>{q.text}<small>Sent. Only your teacher can see it.</small></span></li>)}
        </ul>
      )}
      {data.questions.length > 0 && (
        <>
          <h2>From the room</h2>
          <ul className="questions">
            {data.questions.map((q) => (
              <li key={q.id}>
                <span>{q.text}{(q.answered || q.mine) && <small>{q.answered ? "Answered" : "Yours"}</small>}</span>
                {!q.answered && (
                  <button
                    className="vote"
                    aria-pressed={q.voted}
                    disabled={q.mine}
                    aria-label={`I have this question too. ${q.votes} so far.`}
                    onClick={() => void act(() => vote({ ...auth, questionId: q.id, on: !q.voted }))}
                  >
                    ▲ {q.votes}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
