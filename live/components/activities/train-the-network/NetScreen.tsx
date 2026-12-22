"use client";

import { useQuery } from "convex/react";
import { mmss, useCountdown } from "@/components/engine/useCountdown";
import { CLUES, NEW_EMAILS, TRAINING, type Email } from "@/content/emails";
import { api } from "@/convex/_generated/api";
import { isRight, MACHINE_STEPS, newEmailScore, TEAMS, trainMachine } from "@/shared/network";
import { ErrorChart, TEAM_COLORS, type Line } from "./ErrorChart";
import { useMachine } from "./useMachine";

type Data = NonNullable<typeof api.activities.trainTheNetwork.screen._returnType>;
type Run = NonNullable<Data["run"]>;

export function NetScreen({ code }: { code: string }) {
  const data = useQuery(api.activities.trainTheNetwork.screen, { code });
  if (!data) return null;
  if (!data.run) return <Ready alone={data.phase === "alone"} />;
  if (data.phase === "fresh" && data.run.newScores) return <NewEmails scores={data.run.newScores} />;
  return <Race key={data.run.id} run={data.run} phase={data.phase} />;
}

const EXAMPLES = [TRAINING[0]!, TRAINING[12]!];

function Ready({ alone }: { alone: boolean }) {
  return (
    <div className="screen-body">
      <h1 className="screen-title">Spam or fine?</h1>
      <p className="screen-sub">{alone ? "Set five sliders. Score it. Try to beat your last score." : "A tiny network looks at five clues. You decide how much each one counts."}</p>
      <ul className="mail-examples">
        {EXAMPLES.map((e) => <Mail key={e.subject} email={e} />)}
        <li className="source">Made-up emails</li>
      </ul>
    </div>
  );
}

function Mail({ email }: { email: Email }) {
  return (
    <li>
      <span><strong>{email.from}</strong> {email.subject}</span>
      <small>{CLUES.filter((_, i) => email.clues[i]).join(" · ")}</small>
    </li>
  );
}

function Race({ run, phase }: { run: Run; phase: string }) {
  const machine = useMachine(phase === "machine");
  const lines: Line[] = Array.from({ length: run.teams }, (_, i) => ({
    name: TEAMS[i]!,
    color: TEAM_COLORS[i]!,
    points: run.points.map((p) => ({ x: Math.min(1, p.at / run.ms), error: p.errors[i]! })),
  }));
  if (phase === "machine") lines.push({ name: "Machine", color: "#1A1A1A", thick: true, points: machine.points });
  return (
    <div className="screen-body race">
      <div className="race-top">
        <div>
          <h1>How wrong we are</h1>
          <p className="screen-sub">
            {phase === "machine"
              ? `Now the machine moves the sliders. Step ${machine.step} of ${MACHINE_STEPS}, slowed down.`
              : phase === "raced" ? "Time. Lower is better." : "Move your slider. Lower is better."}
          </p>
        </div>
        {phase === "race" && <Clock endsAt={run.endsAt} />}
      </div>
      <ErrorChart lines={lines} xStart="Start" xEnd={phase === "machine" ? "Finish" : mmss(Math.round(run.ms / 1000))} />
    </div>
  );
}

function Clock({ endsAt }: { endsAt: number }) {
  const left = useCountdown(endsAt);
  return left === null ? null : <p className="big-clock mono" role="timer">{mmss(left)}</p>;
}

/** Teams stay in the same order as before. This isn't a ranking. */
function NewEmails({ scores }: { scores: number[] }) {
  const machine = trainMachine().at(-1)!;
  const rows = [...scores.map((n, i) => ({ name: TEAMS[i]!, n, color: TEAM_COLORS[i]! })), { name: "Machine", n: newEmailScore(machine), color: "#1A1A1A" }];
  const missed = NEW_EMAILS.filter((e) => !isRight(machine, e));
  return (
    <div className="screen-body">
      <h1>{NEW_EMAILS.length} emails nobody trained on</h1>
      <div className="fresh">
        <ul className="fresh-scores">
          {rows.map((r) => (
            <li key={r.name}>
              <span>{r.name}</span>
              <span className="fresh-track"><span style={{ width: `${(100 * r.n) / NEW_EMAILS.length}%`, background: r.color }} /></span>
              <strong className="mono">{r.n}</strong>
            </li>
          ))}
        </ul>
        <section>
          <h2>The machine got these wrong</h2>
          <ul className="missed">
            {missed.slice(0, 3).map((e) => <li key={e.subject}><strong>{e.from}</strong> {e.subject} <em>{e.spam ? "was spam" : "was fine"}</em></li>)}
          </ul>
        </section>
      </div>
      <p className="source">Number right out of {NEW_EMAILS.length}. Made-up emails.</p>
    </div>
  );
}
