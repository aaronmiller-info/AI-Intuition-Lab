import { Host } from "@/components/engine/Host";

export default async function Page({ params }: PageProps<"/host/[code]">) {
  return <Host code={(await params).code.toUpperCase()} />;
}
