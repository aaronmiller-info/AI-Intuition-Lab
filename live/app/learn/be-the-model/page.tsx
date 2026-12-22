import type { Metadata } from "next";
import { ModelProvider } from "@/components/activities/be-the-model/ModelProvider";
import { ModelSolo } from "@/components/activities/be-the-model/ModelSolo";

export const metadata: Metadata = { title: "Be the model | AI Intuition Lab" };

export default function Page() {
  return (
    <ModelProvider>
      <ModelSolo />
    </ModelProvider>
  );
}
