import type { ReactNode } from "react";
import { Backend } from "@/components/engine/Backend";

/** Only the live rooms use the backend. Everything under /learn works without it. */
export default function LiveLayout({ children }: { children: ReactNode }) {
  return <Backend>{children}</Backend>;
}
