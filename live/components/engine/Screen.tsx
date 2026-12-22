"use client";

import { useQuery } from "convex/react";
import { QRCodeSVG } from "qrcode.react";
import { viewsFor } from "@/components/activities/registry";
import { api } from "@/convex/_generated/api";

export function Screen({ code, joinOrigin }: { code: string; joinOrigin: string | null }) {
  const room = useQuery(api.rooms.view, { code });
  const here = useQuery(api.rooms.headcount, { code });
  if (room === undefined) return <main className="screen" />;
  if (room === null) {
    return (
      <main className="screen center">
        <h1>This room has ended.</h1>
      </main>
    );
  }
  const origin = joinOrigin ?? window.location.origin;
  const views = viewsFor(room.activity);
  if (!views) {
    return (
      <main className="screen join">
        <QRCodeSVG className="qr" value={`${origin}/r/${code}`} bgColor="#FAF7F2" fgColor="#1A1A1A" level="M" />
        <div>
          <p className="join-url">{origin.replace(/^https?:\/\//, "")}</p>
          <p className="join-code">{code}</p>
          <p className="join-here"><strong>{here ?? 0}</strong> here</p>
        </div>
      </main>
    );
  }
  return (
    <main className="screen">
      <views.Screen code={code} />
      <footer className="screen-foot">
        <span>{origin.replace(/^https?:\/\//, "")}</span>
        <strong>{code}</strong>
      </footer>
    </main>
  );
}
