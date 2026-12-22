import { Phone } from "@/components/engine/Phone";

export default async function Page({ params }: PageProps<"/r/[code]">) {
  return <Phone code={(await params).code.toUpperCase()} />;
}
