"use client";

import { useQuery } from "convex/react";
import { mmss, useCountdown } from "@/components/engine/useCountdown";
import { api } from "@/convex/_generated/api";

export function CheckScreen({ code }: { code: string }) {
  const here = useQuery(api.rooms.headcount, { code });
  const data = useQuery(api.activities.check.screen, { code });
  if (data === undefined) return null;
  if (!data || data.phase === "choosing") {
    return (
      <div className="screen-body center">
        <h1 className="screen-title">Quick check</h1>
        <p className="screen-sub">One question. A sentence or two. No grade.</p>
      </div>
    );
  }
  const { projector } = data;
  if (projector) return <Shown prompt={data.prompt} projector={projector} />;
  return (
    <div className="screen-body">
      <p className="sentence question">{data.prompt}</p>
      <div className="counting split">
        <p><strong>{data.answered}</strong> of {Math.max(here ?? 0, data.answered)}</p>
        {data.phase === "answering" ? <Clock endsAt={data.endsAt} /> : <span>Answers are in.</span>}
      </div>
    </div>
  );
}

function Clock({ endsAt }: { endsAt: number }) {
  const left = useCountdown(endsAt);
  return left === null ? null : <p className="big-clock mono" role="timer">{mmss(left)}</p>;
}

type Projector = NonNullable<NonNullable<typeof api.activities.check.screen._returnType>["projector"]>;

/** Every row looks alike on purpose. The screen never says which answers were right. */
function Shown({ prompt, projector }: { prompt: string; projector: Projector }) {
  return (
    <div className="screen-body">
      <p className="screen-prompt">{prompt}</p>
      {projector.show === "answers" ? (
        <ul className={`quotes${projector.answers.join("").length > 320 ? " many" : ""}`}>
          {projector.answers.map((a) => <li key={a}>{a}</li>)}
        </ul>
      ) : (
        <Counts projector={projector} />
      )}
    </div>
  );
}

function Counts({ projector }: { projector: Extract<Projector, { rows: unknown }> }) {
  const two = projector.show === "rounds";
  const rows = two ? projector.rows : projector.rows.map((r) => ({ label: r.label, before: 0, after: r.count }));
  const max = Math.max(1, ...rows.map((r) => Math.max(r.before, r.after)));
  const bar = (n: number, name: string) => (
    <span className={`count-bar ${name}`}>
      <span style={{ width: `calc((100% - 2.2em) * ${n / max})` }} />
      <strong className="mono">{n}</strong>
    </span>
  );
  return (
    <>
      <ul className={`counts${rows.length > 5 ? " many" : ""}${two ? " two" : ""}`}>
        {rows.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            <span>{two && bar(r.before, "before")}{bar(r.after, "after")}</span>
          </li>
        ))}
      </ul>
      {two && <p className="source count-key"><span className="before" /> first time <span className="after" /> second time</p>}
    </>
  );
}
