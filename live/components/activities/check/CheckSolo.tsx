"use client";

import { useState } from "react";
import { SoloPage, StepHeading } from "@/components/engine/SoloPage";
import { CHECKS } from "@/content/public";
import { MAX_ANSWER } from "@/shared/check";

const JUDGE = ["I had it", "Part of it", "Not yet"];

/** The learner judges their own answer. Nothing is sent, saved or scored. */
export function CheckSolo() {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState("");
  const [shown, setShown] = useState(false);
  const [judged, setJudged] = useState<string | null>(null);
  const [earlier, setEarlier] = useState<string | null>(null);
  const question = CHECKS[index]!;

  function go(next: number, keep: string | null) {
    setIndex(next);
    setText("");
    setShown(false);
    setJudged(null);
    setEarlier(keep);
  }

  return (
    <SoloPage
      title="Quick check"
      intro={<p>Answer in a sentence or two, in your own words. Then see what a sound answer includes and decide how yours did. Your answer stays on this page.</p>}
    >
      <section className="stack" aria-label={`Question ${index + 1} of ${CHECKS.length}`}>
        <p className="eyebrow">Question {index + 1} of {CHECKS.length}</p>
        {!shown ? (
          <form key={`${index}${earlier}`} className="stack" onSubmit={(e) => { e.preventDefault(); if (text.trim()) setShown(true); }}>
            <label className="phone-question" htmlFor="answer">{question.prompt}</label>
            {earlier && <p className="hint">Your first answer: {earlier}</p>}
            <textarea id="answer" className="field small" rows={4} maxLength={MAX_ANSWER} value={text} onChange={(e) => setText(e.target.value)} autoFocus={index > 0 || earlier !== null} />
            <button className="btn primary big" disabled={!text.trim()}>See what a sound answer includes</button>
          </form>
        ) : (
          <>
            <p className="phone-question">{question.prompt}</p>
            <div className="side-by-side">
              <div>
                <h2>You said</h2>
                <p className="said">{text.trim()}</p>
              </div>
              <div>
                <StepHeading>A sound answer includes</StepHeading>
                <p>{question.note}</p>
              </div>
            </div>
            <div role="group" aria-label="How did yours do?" className="stack tight">
              <h2>How did yours do?</h2>
              <div className="actions">
                {JUDGE.map((j) => <button key={j} className="btn" aria-pressed={judged === j} onClick={() => setJudged(j)}>{j}</button>)}
              </div>
            </div>
            {judged && (
              <div className="actions">
                {judged !== JUDGE[0] && <button className="btn primary" onClick={() => go(index, text.trim())}>Say it again in my own words</button>}
                {index + 1 < CHECKS.length
                  ? <button className={`btn${judged === JUDGE[0] ? " primary" : ""}`} onClick={() => go(index + 1, null)}>Next question</button>
                  : <p>That&apos;s the last question.</p>}
              </div>
            )}
          </>
        )}
      </section>
    </SoloPage>
  );
}
