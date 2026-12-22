"use client";

import { useState } from "react";
import { MAX_WORD, parseWord } from "@/shared/words";

/** The one-word answer box, used live and solo. */
export function WordForm({ text, first = "", busy, error, button, onWord }: {
  text: string;
  first?: string;
  busy?: boolean;
  error?: string | null;
  button: string;
  onWord: (word: string) => void;
}) {
  const [word, setWord] = useState(first);
  const spaced = /\S\s+\S/.test(word);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (parseWord(word)) onWord(word);
      }}
    >
      <p className="phone-sentence">{text} <span className="blank" role="img" aria-label="blank" /></p>
      <label htmlFor="word">What&apos;s the next word?</label>
      <input
        id="word"
        className="field"
        value={word}
        onChange={(e) => setWord(e.target.value)}
        maxLength={MAX_WORD + 4}
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="send"
        aria-describedby="word-hint"
        autoFocus
      />
      <button className="btn primary big" disabled={busy || !parseWord(word)}>{busy ? "Sending…" : button}</button>
      <p id="word-hint" className={error || spaced ? "error" : "hint"} role="status">
        {error ?? (spaced ? "Just one word." : "One word, or a period to end the sentence.")}
      </p>
    </form>
  );
}
