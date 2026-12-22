import type { Metadata } from "next";
import { CheckSolo } from "@/components/activities/check/CheckSolo";

export const metadata: Metadata = { title: "Quick check | AI Intuition Lab" };

export default function Page() {
  return <CheckSolo />;
}
