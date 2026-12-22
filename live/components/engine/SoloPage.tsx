"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

export function SoloPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <main className="solo">
      <Link className="quiet-link" href="/learn">All activities</Link>
      <header className="stack">
        <h1>{title}</h1>
        {intro}
      </header>
      {children}
    </main>
  );
}

/** A heading that takes focus when it appears, so a screen reader announces the new step. */
export function StepHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return <h2 ref={ref} tabIndex={-1} className="step-heading">{children}</h2>;
}
