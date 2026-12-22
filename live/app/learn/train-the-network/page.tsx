import type { Metadata } from "next";
import { NetSolo } from "@/components/activities/train-the-network/NetSolo";

export const metadata: Metadata = { title: "Train the network | AI Intuition Lab" };

export default function Page() {
  return <NetSolo />;
}
