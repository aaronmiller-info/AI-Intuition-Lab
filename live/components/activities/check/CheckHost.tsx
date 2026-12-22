"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { useAct, type HostAuth } from "@/components/engine/client";
import { mmss, useCountdown } from "@/components/engine/useCountdown";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { countRows, SURENESS, type GroupKind } from "@/shared/check";
import { QuestionList } from "./QuestionList";

const check = api.activities.check;
type Run = NonNullable<typeof check.host._returnType["run"]>;
type AnswerId = Id<"checkAnswers">;

export function CheckHost({ auth }: { auth: HostAuth }) {
  const data = useQuery(check.host, auth);
  if (!data) return null;
  if (!data.run) return <QuestionList auth={auth} />;
  return <Round key={data.run.id} auth={auth} run={data.run} open={data.phase === "answering"} />;
}

function Round({ auth, run, open }: { auth: HostAuth; run: Run; open: boolean }) {
  const setClock = useMutation(check.setClock);
  const askAgain = useMutation(check.askAgain);
  const done = useMutation(check.done);
  const project = useMutation(check.project);
  const here = useQuery(api.rooms.headcount, { code: auth.code }) ?? 0;
  const left = useCountdown(run.endsAt);
  const { act, busy, error } = useAct();
  const [deeper, setDeeper] = useState(false);
  const regroup = useGrouping(auth, run, open);
  const total = run.answers.length;
  const show = (projector: Run["projector"]) => void act(() => project({ ...auth, runId: run.id, projector }));

  return (
    <div className="stack check-host">
      <div className="question-line">
        <h1>{run.prompt}</h1>
        {open && left !== null && <span className="clock mono" role="timer">{mmss(left)}</span>}
      </div>
      <div className="actions">
        <span className="answered"><strong className="mono">{total}</strong> of {Math.max(here, total)} answered</span>
        {open && <button className="btn primary" disabled={busy || left === 0} onClick={() => void act(() => setClock({ ...auth, change: "stop" }))}>Stop now</button>}
        <button className="btn" disabled={busy} onClick={() => void act(() => setClock({ ...auth, change: "add30" }))}>{open ? "30 more seconds" : "Take answers for 30 more seconds"}</button>
        {!open && (
          <>
            <button className="btn" disabled={busy || !total} onClick={() => void act(() => askAgain(auth))}>Ask again</button>
            <button className="btn" disabled={busy} onClick={() => void act(() => done(auth))}>Another question</button>
          </>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <Glance run={run} regroup={regroup} />

      <div className="actions">
        <button className="btn" aria-expanded={deeper} disabled={!total} onClick={() => setDeeper(!deeper)}>
          {deeper ? "Hide the answers" : "See every answer"}
        </button>
        <ProjectorButtons run={run} show={show} />
      </div>
      {deeper && <Deeper run={run} show={show} />}
      <Note auth={auth} note={run.note} />
    </div>
  );
}

const ofKind = (run: Run, kind: GroupKind) => run.groups.filter((g) => g.kind === kind);
const textOf = (run: Run, id: AnswerId | undefined) => run.answers.find((a) => a.id === id)?.text;

/** The three things to know while still talking. */
function Glance({ run, regroup }: { run: Run; regroup: () => void }) {
  const total = run.answers.length;
  if (!total) return <p className="glance-empty">Answers show up here as they come in.</p>;
  const grouped = run.groups.length > 0;
  const haveIt = ofKind(run, "sound").reduce((n, g) => n + g.answers.length, 0);
  const sayGot = run.answers.filter((a) => a.sureness === "got").length;
  const top = ofKind(run, "mistaken")[0];
  const sample = textOf(run, (top ?? ofKind(run, "partly")[0] ?? run.groups[0])?.answers[0]) ?? run.answers.at(-1)!.text;
  const before = run.before;
  return (
    <section className="glance" aria-label="At a glance">
      <div>
        <h2>{grouped ? "Have it" : "Say they got it"}</h2>
        <p className="big"><strong className="mono">{grouped ? haveIt : sayGot}</strong> of {total}</p>
        {before && (
          <p className="hint">
            First time: {grouped ? before.groups.filter((g) => g.kind === "sound").reduce((n, g) => n + g.count, 0) : before.got} of {before.answered}
          </p>
        )}
      </div>
      <div>
        <h2>Most common misunderstanding</h2>
        {grouped ? (
          <p className="mid">{top ? <>{top.label} <span className="mono">({top.answers.length})</span></> : "None so far"}</p>
        ) : (
          <p className="hint">{run.canGroup ? "Sorting the answers…" : "Sorting isn't set up, so tap “See every answer.”"}</p>
        )}
      </div>
      <div>
        <h2>{top ? "In their words" : "One answer"}</h2>
        <p className="mid">&ldquo;{sample}&rdquo;</p>
      </div>
      <GroupingStatus run={run} regroup={regroup} />
    </section>
  );
}

function GroupingStatus({ run, regroup }: { run: Run; regroup: () => void }) {
  if (!run.canGroup) return null;
  const { status } = run.grouping;
  const left = run.ungrouped.length;
  return (
    <p className="glance-status hint" role="status">
      {status === "failed" ? "The last sort didn't work. " : status === "running" ? "Sorting… " : ""}
      {left ? `${left} not sorted yet. ` : run.groups.length ? "Every answer is sorted. " : ""}
      Sorted by AI, so check before you rely on it.
      {status !== "running" && left > 0 && <> <button className="btn small" onClick={regroup}>Sort again</button></>}
    </p>
  );
}

/** Asks for a new sort when there's something new to sort, and once more when the round closes. */
function useGrouping(auth: HostAuth, run: Run, open: boolean) {
  const group = useMutation(check.group);
  const askedFor = useRef("");
  const { code, hostKey } = auth;
  const { id, canGroup, grouping, ungrouped } = run;
  const enough = open ? ungrouped.length >= 4 : ungrouped.length >= 1;
  const signature = `${open}|${run.note}|${run.answers.map((a) => a.id).join()}`;
  const ready = canGroup && enough && grouping.status !== "running";
  useEffect(() => {
    if (!ready || askedFor.current === signature) return;
    // While answers are arriving, let a few land first.
    const timer = setTimeout(() => {
      askedFor.current = signature;
      void group({ code, hostKey, runId: id }).catch(console.error);
    }, open ? 1500 : 200);
    return () => clearTimeout(timer);
  }, [ready, signature, open, group, code, hostKey, id]);
  // A sort that never comes back would block the next one, so look again after a minute.
  useEffect(() => {
    if (grouping.status !== "running") return;
    const timer = setTimeout(() => void group({ code, hostKey, runId: id }).catch(console.error), 62_000);
    return () => clearTimeout(timer);
  }, [grouping.status, grouping.pass, group, code, hostKey, id]);
  return () => void group({ code, hostKey, runId: id });
}

function ProjectorButtons({ run, show }: { run: Run; show: (p: Run["projector"]) => void }) {
  const on = run.projector?.show;
  const sureness = SURENESS.map((s) => ({ label: s.label, count: run.answers.filter((a) => a.sureness === s.value).length }));
  const groups = run.groups.map((g) => ({ label: g.label, count: g.answers.length }));
  if (groups.length && run.ungrouped.length) groups.push({ label: "Not sorted", count: run.ungrouped.length });
  const bothRounds = () => {
    const labels = [...new Set([...run.groups, ...run.before!.groups].map((g) => g.label))];
    const count = (list: { label: string; n: number }[], label: string) => list.filter((g) => g.label === label).reduce((n, g) => n + g.n, 0);
    const first = run.before!.groups.map((g) => ({ label: g.label, n: g.count }));
    const second = run.groups.map((g) => ({ label: g.label, n: g.answers.length }));
    const top = countRows(labels.map((label) => ({ label, count: count(first, label) + count(second, label) }))).map((r) => r.label);
    const rest = labels.filter((l) => !top.includes(l));
    const sum = (list: typeof first, names: string[]) => names.reduce((n, l) => n + count(list, l), 0);
    show({ show: "rounds", rows: top.map((label) => {
      const names = labels.includes(label) ? [label] : rest;
      return { label, before: sum(first, names), after: sum(second, names) };
    }) });
  };
  return (
    <span className="to-projector" role="group" aria-label="Put on the projector">
      <span>Projector:</span>
      {groups.length > 0 && <button className="btn small" onClick={() => show({ show: "counts", rows: countRows(groups) })}>Show group counts</button>}
      <button className="btn small" disabled={!run.answers.length} onClick={() => show({ show: "counts", rows: sureness })}>Show how sure</button>
      {groups.length > 0 && run.before && run.before.groups.length > 0 && <button className="btn small" onClick={bothRounds}>Show both rounds</button>}
      {on && <button className="btn small primary" onClick={() => show(null)}>Take it down</button>}
    </span>
  );
}

const KIND_NAMES: Record<GroupKind, string> = {
  sound: "Sound",
  partly: "Partly there",
  mistaken: "Misunderstanding",
  unclear: "Can't tell",
};

function Deeper({ run, show }: { run: Run; show: (p: Run["projector"]) => void }) {
  const [picked, setPicked] = useState<AnswerId[]>([]);
  const toggle = (id: AnswerId) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const texts = picked.map((id) => textOf(run, id)).filter((t) => t !== undefined);
  const list = (ids: AnswerId[]) => (
    <ul className="answers">
      {ids.map((id) => {
        const answer = run.answers.find((a) => a.id === id)!;
        return (
          <li key={id}>
            <label>
              <input type="checkbox" checked={picked.includes(id)} onChange={() => toggle(id)} />
              <span>{answer.text}</span>
            </label>
            <small>{SURENESS.find((s) => s.value === answer.sureness)?.label ?? "Didn't say"}</small>
          </li>
        );
      })}
    </ul>
  );
  return (
    <section className="stack">
      <div className="actions">
        <button className="btn" disabled={!texts.length} onClick={() => show({ show: "answers", answers: texts })}>
          {texts.length ? `Put ${texts.length} on the projector` : "Check answers to put them on the projector"}
        </button>
        <span className="hint">They show without nicknames.</span>
      </div>
      {run.groups.map((g) => (
        <section key={`${g.kind}${g.label}`} className={`group ${g.kind}`}>
          <h3><span>{KIND_NAMES[g.kind]}</span> {g.label} <span className="mono">{g.answers.length}</span></h3>
          {list(g.answers)}
        </section>
      ))}
      {run.ungrouped.length > 0 && (
        <section className="group">
          <h3>{run.groups.length ? "Not sorted yet" : "All answers"} <span className="mono">{run.ungrouped.length}</span></h3>
          {list(run.ungrouped)}
        </section>
      )}
    </section>
  );
}

function Note({ auth, note }: { auth: HostAuth; note: string }) {
  const setNote = useMutation(check.setNote);
  const [editing, setEditing] = useState(false);
  const { act, busy, error } = useAct();
  if (!editing) {
    return (
      <section className="note">
        <h2>What a sound answer includes</h2>
        <p>{note || "No note yet, so the sorting relies on what the AI already knows."}</p>
        <button className="btn small" onClick={() => setEditing(true)}>{note ? "Change for this round" : "Add a note"}</button>
      </section>
    );
  }
  return (
    <form
      className="note stack tight"
      onSubmit={(e) => {
        e.preventDefault();
        const next = String(new FormData(e.currentTarget).get("note"));
        void act(() => setNote({ ...auth, note: next })).then((ok) => ok && setEditing(false));
      }}
    >
      <label htmlFor="note">What a sound answer includes</label>
      <textarea id="note" name="note" className="field small" rows={3} defaultValue={note} autoFocus />
      <span className="actions">
        <button className="btn primary" disabled={busy}>Save and sort again</button>
        <button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button>
      </span>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
