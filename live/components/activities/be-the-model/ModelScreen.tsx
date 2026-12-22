"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { appendWord } from "@/shared/words";
import { ClassBars, ModelBars, modelSource } from "./Bars";

export function ModelScreen({ code }: { code: string }) {
  const here = useQuery(api.rooms.headcount, { code });
  const data = useQuery(api.activities.beTheModel.screen, { code });
  if (data === undefined) return null;
  if (!data || data.phase === "choosing") {
    return (
      <div className="screen-body center">
        <h1 className="screen-title">Be the model</h1>
        <p className="screen-sub">You get the start of a sentence. Type the next word.</p>
      </div>
    );
  }
  const { revealed } = data;
  const picked = revealed?.picks.at(-1);
  return (
    <div className="screen-body">
      <p className={`sentence${data.text.length > 90 ? " long" : ""}${revealed ? " small" : ""}`}>
        {picked ? (
          <>
            {appendWord(data.text, picked).slice(0, -picked.length)}
            <mark key={revealed!.picks.length}>{picked}</mark>
          </>
        ) : (
          <>{data.text} <span className="blank" role="img" aria-label="blank" /></>
        )}
      </p>
      {revealed ? (
        <div className="compare">
            <section className="ours">
              <h2>Our class <span className="temp">temperature <span className="mono">{revealed.temperature.toFixed(1)}</span></span></h2>
              {revealed.shares.length ? (
                <>
                  <ClassBars shares={revealed.shares} temperature={revealed.temperature} picked={picked} rows={5} />
                  {revealed.picks.length > 1 && <p className="source">Drawn: {revealed.picks.slice(-5).join(", ")}</p>}
                </>
              ) : (
                <p className="none">No words yet.</p>
              )}
            </section>
            <section className="theirs">
              <h2>{revealed.model ? revealed.model.model : "Language model"}</h2>
              {revealed.model ? (
                <>
                  <ModelBars model={revealed.model} shares={revealed.shares} rows={5} />
                  <p className="source">Real model, {modelSource(revealed.model)}. <u>Underlined</u>: we said it too.</p>
                </>
              ) : (
                <p className="none">No model result for this sentence.</p>
              )}
            </section>
        </div>
      ) : (
        <div className="counting">
          <strong>{data.answered}</strong> of {Math.max(here ?? 0, data.answered)}
          <span>{data.phase === "answering" ? "What's the next word?" : "Answers are in."}</span>
        </div>
      )}
    </div>
  );
}
