"use client";

import { errorMessage } from "@/components/engine/client";

export default function ErrorPage({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <main className="notice">
      <h1>{errorMessage(error)}</h1>
      <button className="btn" onClick={retry}>Try again</button>
    </main>
  );
}
