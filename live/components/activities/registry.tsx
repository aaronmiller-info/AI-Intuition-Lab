"use client";

import type { ComponentType } from "react";
import type { HostAuth, StudentAuth } from "@/components/engine/client";
import { CheckHost } from "./check/CheckHost";
import { CheckPhone } from "./check/CheckPhone";
import { CheckScreen } from "./check/CheckScreen";
import { ModelHost } from "./be-the-model/ModelHost";
import { ModelPhone } from "./be-the-model/ModelPhone";
import { ModelScreen } from "./be-the-model/ModelScreen";
import { NetHost } from "./train-the-network/NetHost";
import { NetPhone } from "./train-the-network/NetPhone";
import { NetScreen } from "./train-the-network/NetScreen";

export type ActivityViews = {
  id: string;
  name: string;
  Host: ComponentType<{ auth: HostAuth }>;
  Screen: ComponentType<{ code: string }>;
  Phone: ComponentType<{ auth: StudentAuth }>;
};

/** The client half of an activity. Its server half is in convex/activities/registry.ts. */
export const ACTIVITY_VIEWS: ActivityViews[] = [
  { id: "be-the-model", name: "Be the Model", Host: ModelHost, Screen: ModelScreen, Phone: ModelPhone },
  { id: "check", name: "Check", Host: CheckHost, Screen: CheckScreen, Phone: CheckPhone },
  { id: "train-the-network", name: "Train the Network", Host: NetHost, Screen: NetScreen, Phone: NetPhone },
];

export const viewsFor = (id: string | null) => ACTIVITY_VIEWS.find((a) => a.id === id);
