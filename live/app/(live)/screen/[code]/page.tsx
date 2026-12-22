import { connection } from "next/server";
import { Screen } from "@/components/engine/Screen";

export default async function Page({ params }: PageProps<"/screen/[code]">) {
  await connection();
  // Set by scripts/start.ts so the QR code works from phones when run locally.
  return <Screen code={(await params).code.toUpperCase()} joinOrigin={process.env.JOIN_ORIGIN ?? null} />;
}
