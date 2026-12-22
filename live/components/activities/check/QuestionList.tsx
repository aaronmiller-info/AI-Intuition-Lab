"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { useAct, type HostAuth } from "@/components/engine/client";
import { api } from "@/convex/_generated/api";

const check = api.activities.check;
type Saved = (typeof check.saved._returnType)[number];
const BLANK = { key: null, prompt: "", note: "", watchFor: "", lastChecked: null };

const day = (iso: string) =>
  new Date(`${iso}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const today = () => new Date().toLocaleDateString("en-CA");

/** One tap asks a saved question. Typing one and pressing Return asks it right away. */
export function QuestionList({ auth }: { auth: HostAuth }) {
  const saved = useQuery(check.saved, auth);
  const start = useMutation(check.start);
  const [typed, setTyped] = useState("");
  const [editing, setEditing] = useState<Saved | typeof BLANK | null>(null);
  const { act, busy, error } = useAct();
  const ask = ({ prompt, note, watchFor }: Omit<Saved, "key" | "lastChecked">) =>
    void act(() => start({ ...auth, prompt, note, watchFor }));

  if (editing) return <EditQuestion auth={auth} question={editing} close={() => setEditing(null)} />;
  return (
    <section className="stack">
      <h1>Tap a question to ask it</h1>
      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) ask({ prompt: typed, note: "", watchFor: "" }); }}>
        <input className="field" aria-label="Type a question" placeholder="Or type one and press Return" value={typed} maxLength={400} onChange={(e) => setTyped(e.target.value)} />
        <button className="btn primary" disabled={busy || !typed.trim()}>Ask</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="openings saved">
        {saved?.map((q) => (
          <li key={q.key}>
            <button disabled={busy} onClick={() => ask(q)}>
              <strong>{q.prompt}</strong>
              <span>{q.lastChecked ? `Last checked ${day(q.lastChecked)}` : "Not checked yet"}</span>
            </button>
            <button className="btn small" aria-label={`Edit: ${q.prompt}`} onClick={() => setEditing(q)}>Edit</button>
          </li>
        ))}
      </ul>
      <button className="btn" onClick={() => setEditing({ ...BLANK, prompt: typed })}>Save a new question</button>
    </section>
  );
}

function EditQuestion({ auth, question, close }: { auth: HostAuth; question: Saved | typeof BLANK; close: () => void }) {
  const save = useMutation(check.save);
  const { act, busy, error } = useAct();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const text = (name: string) => String(form.get(name));
        const lastChecked = form.get("checked") ? today() : question.lastChecked;
        void act(() => save({ ...auth, key: question.key, prompt: text("prompt"), note: text("note"), watchFor: text("watchFor"), lastChecked }))
          .then((ok) => ok && close());
      }}
    >
      <h1>{question.key ? "Edit question" : "New question"}</h1>
      <label>Question<textarea name="prompt" className="field small" rows={2} required defaultValue={question.prompt} /></label>
      <label>What a sound answer includes<textarea name="note" className="field small" rows={3} defaultValue={question.note} /></label>
      <label>Misunderstandings to listen for<textarea name="watchFor" className="field small" rows={3} defaultValue={question.watchFor} /></label>
      <label className="check">
        <input type="checkbox" name="checked" /> I checked today that this is still true
        {question.lastChecked && <span className="hint">(last checked {day(question.lastChecked)})</span>}
      </label>
      <span className="actions">
        <button className="btn primary" disabled={busy}>Save</button>
        <button type="button" className="btn" onClick={close}>Cancel</button>
      </span>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
