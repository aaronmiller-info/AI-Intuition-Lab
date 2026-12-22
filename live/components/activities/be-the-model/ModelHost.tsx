"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { useAct, type HostAuth } from "@/components/engine/client";
import { OPENING_NOTES } from "@/content/host-notes";
import { OPENINGS } from "@/content/public";
import { api } from "@/convex/_generated/api";
import { MODEL, type ModelResult } from "@/shared/modelResult";
import { appendWord } from "@/shared/words";
import { ClassBars, ModelBars, modelSource } from "./Bars";
import { useLiveModel } from "./ModelProvider";
import { storedResult } from "./stored";

const btm = api.activities.beTheModel;

export function ModelHost({ auth }: { auth: HostAuth }) {
  const data = useQuery(btm.host, auth);
  const step = useMutation(btm.step);
  const draw = useMutation(btm.draw);
  const nextRound = useMutation(btm.nextRound);
  const setHidden = useMutation(btm.setHidden);
  const { act, busy, error } = useAct();
  useModelResults(auth, data?.round ?? null);

  if (!data) return null;
  const { phase, round } = data;
  if (!round || phase === "choosing") return <Openings auth={auth} />;
  const picked = round.picks.at(-1);

  return (
    <div className="host-body">
      <section className="stack">
        <p className="host-sentence">
          {picked ? <>{appendWord(round.text, picked).slice(0, -picked.length)}<mark>{picked}</mark></> : <>{round.text} <span className="blank" /></>}
        </p>
        <div className="actions">
          {phase === "answering" && (
            <button className="btn primary big" disabled={busy} onClick={() => void act(() => step({ ...auth, to: "closed" }))}>
              Stop answers
            </button>
          )}
          {phase === "closed" && (
            <>
              <button className="btn primary big" disabled={busy} onClick={() => void act(() => step({ ...auth, to: "revealed" }))}>
                Reveal
              </button>
              <button className="btn" disabled={busy} onClick={() => void act(() => step({ ...auth, to: "answering" }))}>
                Take more answers
              </button>
            </>
          )}
          {phase === "revealed" && (
            <>
              <button className={`btn big ${picked ? "" : "primary"}`} disabled={busy || !round.shares.length} onClick={() => void act(() => draw(auth))}>
                {picked ? "Draw again" : "Draw a word"}
              </button>
              <button className="btn primary big" disabled={busy || !picked} onClick={() => void act(() => nextRound(auth))}>
                Next word
              </button>
            </>
          )}
          <button className="btn" disabled={busy} onClick={() => void act(() => step({ ...auth, to: "choosing" }))}>
            New sentence
          </button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <Temperature key={round.id} auth={auth} value={round.temperature} />
        <div className="host-compare">
          <div className="ours">
            <h2>Our class at this temperature</h2>
            {round.shares.length > 0 && <ClassBars shares={round.shares} temperature={round.temperature} picked={picked} />}
          </div>
          <div className="theirs">
            <h2>{MODEL.name}</h2>
            {round.model ? (
              <>
                <ModelBars model={round.model} shares={round.shares} />
                <p className="hint">Real model, {modelSource(round.model)}</p>
              </>
            ) : (
              <p className="hint">No result for this sentence yet.</p>
            )}
            <ModelStatus />
          </div>
        </div>
      </section>
      <section>
        <h2>{round.answered} answered</h2>
        {round.matchSpread && (
          <p>Match with the model: middle of the room <strong>{round.matchSpread.middle}</strong>, half the room between {round.matchSpread.low} and {round.matchSpread.high}.</p>
        )}
        <p className="hint">Only you can see this list. Hide anything you don&apos;t want on the projector.</p>
        <ul className="word-list">
          {round.all.map((w) => {
            const hidden = round.hidden.includes(w.norm);
            return (
              <li key={w.norm} className={hidden ? "is-hidden" : undefined}>
                <span>{w.display}</span>
                <span className="mono">{w.count}</span>
                <button className="btn small" onClick={() => void act(() => setHidden({ ...auth, norm: w.norm, hidden: !hidden }))}>
                  {hidden ? "Show" : "Hide"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/** Finds a result for each new sentence as soon as the round starts, so it's ready by the reveal. */
function useModelResults(auth: HostAuth, round: { id: string; text: string; model: ModelResult | null } | null) {
  const { status, run } = useLiveModel();
  const setModel = useMutation(btm.setModel);
  const roundId = round?.id;
  const text = round?.text;
  const missing = round !== null && round.model === null;
  const { code, hostKey } = auth;
  useEffect(() => {
    if (!missing || !roundId || !text) return;
    const saved = storedResult(text);
    if (!saved && status !== "ready") return;
    let stale = false;
    void (saved ? Promise.resolve(saved) : run(text)).then((model) => {
      if (model && !stale) return setModel({ code, hostKey, roundId: roundId as never, model });
    });
    return () => { stale = true; };
  }, [status, run, setModel, code, hostKey, roundId, text, missing]);
}

function ModelStatus() {
  const { status, fraction, load } = useLiveModel();
  if (status === "ready") return <p className="hint">Live model is ready.</p>;
  if (status === "loading") return <p className="hint" role="status">Loading the live model… {Math.round(fraction * 100)}%</p>;
  return (
    <div className="stack tight">
      <p className="hint">
        {status === "failed"
          ? "The live model couldn't load. The five openings still have saved results."
          : `The live model isn't loaded. The first time is a ${MODEL.downloadSize} download, so do it before class.`}
      </p>
      <button className="btn small" onClick={load}>{status === "failed" ? "Try again" : "Load live model"}</button>
    </div>
  );
}

function Temperature({ auth, value }: { auth: HostAuth; value: number }) {
  const setTemperature = useMutation(btm.setTemperature);
  const [local, setLocal] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <div className="temperature">
      <label htmlFor="temperature">Temperature <strong className="mono">{local.toFixed(1)}</strong></label>
      <input
        id="temperature"
        type="range"
        min={0}
        max={2}
        step={0.1}
        value={local}
        onChange={(e) => {
          const temperature = Number(e.target.value);
          setLocal(temperature);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void setTemperature({ ...auth, temperature }), 80);
        }}
      />
      <span className="ends"><span>Always the top word</span><span>Spread out</span></span>
    </div>
  );
}

function Openings({ auth }: { auth: HostAuth }) {
  const start = useMutation(btm.start);
  const [own, setOwn] = useState("");
  const { act, busy, error } = useAct();
  const begin = (text: string) => void act(() => start({ ...auth, text, model: storedResult(text) }));
  return (
    <div className="host-body">
      <section className="stack">
        <h1>Pick a sentence to start</h1>
        <ul className="openings">
          {OPENINGS.map((o) => (
            <li key={o.id}>
              <button disabled={busy} onClick={() => begin(o.text)}>
                <strong>{o.text} …</strong>
                <span>{OPENING_NOTES[o.id]}</span>
              </button>
            </li>
          ))}
        </ul>
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); begin(own.trim()); }}>
          <input className="field" aria-label="Your own sentence start" placeholder="Or type your own" value={own} maxLength={200} onChange={(e) => setOwn(e.target.value)} />
          <button className="btn primary" disabled={busy || !own.trim()}>Start</button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      <section>
        <h2>{MODEL.name}</h2>
        <ModelStatus />
      </section>
    </div>
  );
}
