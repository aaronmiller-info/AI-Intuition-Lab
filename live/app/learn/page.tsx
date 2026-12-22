import type { Metadata } from "next";
import Link from "next/link";
import { SOLO } from "@/components/activities/solo";

export const metadata: Metadata = { title: "Try it on your own | AI Intuition Lab" };

export default function Learn() {
  return (
    <main className="solo">
      <header className="stack">
        <p className="eyebrow">AI Intuition Lab</p>
        <h1>See how AI works by doing its job</h1>
        <p>A few short activities. There&apos;s nothing to sign up for, and what you type stays in your browser.</p>
      </header>
      <ul className="openings">
        {SOLO.map((a) => (
          <li key={a.slug}>
            <Link href={`/learn/${a.slug}`}>
              <strong>{a.name}</strong>
              <span>{a.about}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
