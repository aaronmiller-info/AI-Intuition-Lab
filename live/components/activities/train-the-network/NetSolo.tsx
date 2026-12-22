"use client";

import { useState } from "react";
import { SoloPage, StepHeading } from "@/components/engine/SoloPage";
import { CLUES, NEW_EMAILS, TRAINING, type Email } from "@/content/emails";
import { countRight, howWrong, isRight, MACHINE_STEPS, newEmailScore, START, trainMachine } from "@/shared/network";
import { ClueSlider } from "./ClueSlider";
import { ErrorChart } from "./ErrorChart";
import { useMachine } from "./useMachine";

/** One person moves every slider, then watches the machine, then sees new emails. All of it runs in the page. */
export function NetSolo() {
  const [step, setStep] = useState<"mine" | "machine" | "fresh">("mine");
  const [weights, setWeights] = useState(START);
  const [earlier, setEarlier] = useState<number | null>(null);
  const error = howWrong(weights);

  function again() {
    setEarlier(error);
    setWeights(START);
    setStep("mine");
  }

  return (
    <SoloPage
      title="Train the network"
      intro={
        <p>
          This tiny network reads five clues about an email and decides whether it&apos;s spam. You decide how much each
          clue counts. The network starts out badly wrong. Move the sliders to fix it. The emails are made up.
        </p>
      }
    >
      {step === "mine" && (
        <section className="stack" aria-label="Your turn">
          {earlier !== null && <StepHeading>Your turn again. Last time you got to {Math.round(earlier)}.</StepHeading>}
          <div className="solo-error" role="status">
            <p className="team-error">
              <strong className="mono">{Math.round(error)}</strong>
              <span>How wrong it is.<br />0 is perfect, 100 is guessing.</span>
            </p>
          </div>
          <div className="clues">
            {weights.map((w, i) => (
              <ClueSlider key={CLUES[i]} weight={i} value={w} onChange={(v) => setWeights((all) => all.map((x, j) => (j === i ? v : x)))} />
            ))}
          </div>
          <button className="btn primary big" onClick={() => setStep("machine")}>I&apos;m done. Let the machine try</button>
          <Emails weights={weights} emails={TRAINING} title={`The ${TRAINING.length} training emails: ${countRight(weights, TRAINING)} right`} />
        </section>
      )}
      {step === "machine" && <Machine mine={weights} next={() => setStep("fresh")} />}
      {step === "fresh" && <Fresh mine={weights} again={again} />}
    </SoloPage>
  );
}

function Machine({ mine, next }: { mine: number[]; next: () => void }) {
  const [skip, setSkip] = useState(false);
  const { step, done, weights, points } = useMachine(true, skip);
  const you = howWrong(mine);
  return (
    <section className="stack">
      <StepHeading>The machine starts where you did</StepHeading>
      <p>
        It checks which way to nudge each slider to be a little less wrong, nudges all five, and repeats. It does that{" "}
        {MACHINE_STEPS} times. The computer needs only a moment, so this is slowed down.
      </p>
      <ErrorChart
          narrow
          lines={[
            { name: "You", color: "#D32F2F", points: [{ x: 0, error: you }, { x: 1, error: you }] },
            { name: "Machine", color: "#1A1A1A", thick: true, points },
          ]}
          xStart="Start"
          xEnd={`${MACHINE_STEPS} steps`}
      />
      <p role="status">
        {done
          ? `The machine got to ${Math.round(howWrong(weights))}. You got to ${Math.round(you)}. Lower is better.`
          : `Step ${Math.floor(step / 50) * 50} of ${MACHINE_STEPS}`}
      </p>
      {done ? (
        <>
          <h3>Where each of you left the sliders</h3>
          <table className="team-table">
            <thead><tr><th>Clue</th><th>You</th><th>Machine</th></tr></thead>
            <tbody>{CLUES.map((c, i) => <tr key={c}><td>{c}</td><td className="mono">{mine[i]!.toFixed(1)}</td><td className="mono">{weights[i]!.toFixed(1)}</td></tr>)}</tbody>
          </table>
          <p className="hint">Above zero counts toward spam. Below zero counts toward fine.</p>
          <button className="btn primary big" onClick={next}>Try both on new emails</button>
        </>
      ) : (
        <button className="btn" onClick={() => setSkip(true)}>Skip to the end</button>
      )}
    </section>
  );
}

function Fresh({ mine, again }: { mine: number[]; again: () => void }) {
  const machine = trainMachine().at(-1)!;
  return (
    <section className="stack">
      <StepHeading>{NEW_EMAILS.length} emails neither of you trained on</StepHeading>
      <p>You got <strong className="mono">{newEmailScore(mine)}</strong> right. The machine got <strong className="mono">{newEmailScore(machine)}</strong> right.</p>
      <p>
        The machine wasn&apos;t perfect. Some spam looks fine and some real email looks like spam, and five clues can&apos;t tell them all apart.
      </p>
      <button className="btn primary big" onClick={again}>Start over and try to beat your score</button>
      <Emails weights={mine} emails={NEW_EMAILS} title="How your network did" />
      <Emails weights={machine} emails={NEW_EMAILS} title="How the machine did" />
    </section>
  );
}

function Emails({ weights, emails, title }: { weights: number[]; emails: Email[]; title: string }) {
  return (
    <details className="emails">
      <summary>{title}</summary>
      <ul>
        {emails.map((e) => {
          const right = isRight(weights, e);
          return (
            <li key={e.from}>
              <span><strong>{e.from}</strong> {e.subject}<small>{CLUES.filter((_, i) => e.clues[i]).join(" · ") || "No clues"}</small></span>
              <span className={right ? "right" : "error"}>{right ? "✓" : "✗"} {e.spam ? "is spam" : "is fine"}{!right && `, network said ${e.spam ? "fine" : "spam"}`}</span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
