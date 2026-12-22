"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import { useState, type ReactNode } from "react";

/**
 * A local backend is configured as 127.0.0.1, which on a phone means the phone.
 * Use the address this page came from instead.
 */
function backendUrl(): string {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not set. Start the app with npm run class.");
  const { hostname } = typeof window === "undefined" ? { hostname: "" } : window.location;
  const local = /^http:\/\/(127\.0\.0\.1|localhost)/;
  return local.test(url) && hostname ? url.replace(local, `http://${hostname}`) : url;
}

export function Backend({ children }: { children: ReactNode }) {
  const [client] = useState(() => new ConvexReactClient(backendUrl()));
  return <ConvexProvider client={client}>{children}</ConvexProvider>;
}
