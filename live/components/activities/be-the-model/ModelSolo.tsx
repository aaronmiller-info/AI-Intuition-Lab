"use client";

import { useEffect, useState } from "react";
import { SoloPage, StepHeading } from "@/components/engine/SoloPage";
import { OPENINGS } from "@/content/public";
import { MODEL, type ModelResult } from "@/shared/modelResult";
import { matchScore } from "@/shared/score";
import { appendWord, parseWord, type Word } from "@/shared/words";
import { matchNote, ModelBars, modelSource } from "./Bars";
import { useLiveModel } from "./ModelProvider";
import { storedResult } from "./stored";
import { WordForm } from "./WordForm";

export function ModelSolo() {
  const [text, setText] = useState(OPENINGS[0]!.text);
  const [word, setWord] = useState<Word | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const live = useLiveModel();
  const result = useResult(text);
  const score = word && matchScore(result ?? null, word.norm);

  function go(next: string, keep: number | null) {
    setLast(keep);
    setWord(null);
    setText(next);
  }

  return (
    <SoloPage
      title="Be the model"
      intro={
        <p>
          A language model writes one small piece of text at a time. It gives every possible next piece a
          probability, picks one, adds it, and starts again. Guess the next word, then see what a real model expected.
        </p>
      }
    >
      {!word ? (
        <WordForm key={text} text={text} button="See what the model expected" onWord={(w) => setWord(parseWord(w))} />
      ) : (
        <section className="stack">
          <p className="phone-sentence">{text} <mark>{word.display}</mark></p>
          {result === undefined && <p role="status">Asking the model…</p>}
          {result === null && <StepHeading>There&apos;s no model result for this sentence.</StepHeading>}
          {result && (
            <>
              <StepHeading>
                {score === null ? "No score this time." : <>Your match: {score} out of 100</>}
              </StepHeading>
              {score !== null && (
                <p>
                  {matchNote(score)}
                  {last !== null && score !== last && ` ${score > last ? "Up" : "Down"} ${Math.abs(score - last)} from your last guess.`}
                </p>
              )}
              <div className="theirs">
                <h2>What {result.model} expected</h2>
                <ModelBars model={result} shares={[{ ...word, count: 1, p: 1 }]} />
                <p className="hint">
                  Real model, {modelSource(result)}. Models work in word pieces, so some rows aren&apos;t whole words.
                </p>
              </div>
              <Next result={result} text={text} word={word} canUseMine={live.status === "ready"} go={(t) => go(t, score)} />
            </>
          )}
        </section>
      )}
      <Sentences current={text} go={(t) => go(t, null)} />
    </SoloPage>
  );
}

/** Saved result if there is one, else the model running in this browser. `undefined` while it's thinking. */
function useResult(text: string): ModelResult | null | undefined {
  const { status, run } = useLiveModel();
  const saved = storedResult(text);
  const [found, setFound] = useState<{ text: string; result: ModelResult | null } | null>(null);
  const needed = !saved && status === "ready";
  useEffect(() => {
    if (!needed) return;
    let stale = false;
    void run(text).then((result) => { if (!stale) setFound({ text, result }); });
    return () => { stale = true; };
  }, [needed, run, text]);
  if (saved) return saved;
  if (found?.text === text) return found.result;
  return needed ? undefined : null;
}

function Next({ result, text, word, canUseMine, go }: {
  result: ModelResult;
  text: string;
  word: Word;
  canUseMine: boolean;
  go: (text: string) => void;
}) {
  const top = result.tokens[0]!.text;
  const grown = text + top;
  const canGrow = !/\n|<\|/.test(top) && (canUseMine || storedResult(grown) !== null);
  return (
    <div className="actions">
      {canGrow && (
        <button className="btn primary" onClick={() => go(grown)}>
          Add the model&apos;s top pick, &ldquo;{top.trim()}&rdquo;
        </button>
      )}
      {canUseMine && (
        <button className="btn" onClick={() => go(appendWord(text, word.display))}>Add mine, &ldquo;{word.display}&rdquo;</button>
      )}
      {!canGrow && <p className="hint">That&apos;s the end of this saved example. Pick another sentence below.</p>}
    </div>
  );
}

function Sentences({ current, go }: { current: string; go: (text: string) => void }) {
  const { status, fraction, load } = useLiveModel();
  const [own, setOwn] = useState("");
  return (
    <section className="stack" aria-label="Other sentences">
      <h2>Try another sentence</h2>
      <ul className="openings">
        {OPENINGS.filter((o) => o.text !== current).map((o) => (
          <li key={o.id}><button onClick={() => go(o.text)}><strong>{o.text} …</strong></button></li>
        ))}
      </ul>
      {status === "ready" ? (
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); go(own.trim()); }}>
          <input className="field" aria-label="Your own sentence start" placeholder="Or start your own" value={own} maxLength={200} onChange={(e) => setOwn(e.target.value)} />
          <button className="btn primary" disabled={!own.trim()}>Go</button>
        </form>
      ) : status === "loading" ? (
        <p role="status">Downloading the model… {Math.round(fraction * 100)}%</p>
      ) : (
        <div className="callout stack tight">
          <p>
            {status === "failed"
              ? "The model couldn't run in this browser. The saved examples above still work."
              : `Want to use your own sentences? The model can run in your browser. It's a ${MODEL.downloadSize} download, so use Wi-Fi and a laptop. The examples above don't need it.`}
          </p>
          <button className="btn small" onClick={load}>{status === "failed" ? "Try again" : `Download the model (${MODEL.downloadSize})`}</button>
        </div>
      )}
    </section>
  );
}
