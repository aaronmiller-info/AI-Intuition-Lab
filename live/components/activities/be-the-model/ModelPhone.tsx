"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { useAct, type StudentAuth } from "@/components/engine/client";
import { MiddleLine, ScoreCard } from "@/components/engine/ScoreCard";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { matchNote } from "./Bars";
import { WordForm } from "./WordForm";

export function ModelPhone({ auth }: { auth: StudentAuth }) {
  const data = useQuery(api.activities.beTheModel.phone, auth);
  if (data === undefined) return null;
  if (!data || data.phase === "choosing") return <h1>Look up. A sentence is coming.</h1>;
  if (data.phase === "answering") return <Answer key={data.roundId} auth={auth} {...data} />;
  return (
    <div className="stack">
      <h1>{data.phase === "closed" ? "Answers are in. Look up." : "Look up."}</h1>
      {data.mine && <p>You said <strong>{data.mine}</strong>.</p>}
      {data.match && (
        <ScoreCard
          key={data.roundId}
          label="Your match with the model"
          score={data.match.score}
          outOf={100}
          last={data.match.last}
          note={matchNote(data.match.score)}
          Middle={() => <Middle auth={auth} />}
        />
      )}
    </div>
  );
}

function Middle({ auth }: { auth: StudentAuth }) {
  return <MiddleLine middle={useQuery(api.activities.beTheModel.middle, auth)} />;
}

function Answer({ auth, roundId, text, mine }: {
  auth: StudentAuth;
  roundId: Id<"modelRounds">;
  text: string;
  mine: string | null;
}) {
  const submit = useMutation(api.activities.beTheModel.submit);
  const [changing, setChanging] = useState(false);
  const { act, busy, error } = useAct();

  if (mine && !changing) {
    return (
      <div className="stack">
        <p className="phone-sentence">{text} <mark>{mine}</mark></p>
        <h1>Sent.</h1>
        <button className="btn" onClick={() => setChanging(true)}>Change it</button>
      </div>
    );
  }
  return (
    <WordForm
      text={text}
      first={mine ?? ""}
      busy={busy}
      error={error}
      button="Send"
      onWord={(word) => void act(() => submit({ ...auth, roundId, word })).then((ok) => ok && setChanging(false))}
    />
  );
}
