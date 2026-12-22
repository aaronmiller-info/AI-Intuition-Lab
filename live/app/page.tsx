"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <main className="phone">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 4) router.push(`/r/${code}`);
        }}
      >
        <h1>Join a live room</h1>
        <label htmlFor="code">Room code</label>
        <input
          id="code"
          className="field code-field"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus
        />
        <button className="btn primary big" disabled={code.length !== 4}>Join</button>
        <hr />
        <Link className="btn" href="/learn">No room? Try it on your own</Link>
        <Link className="quiet-link" href="/host">Teaching? Open a room</Link>
      </form>
    </main>
  );
}
