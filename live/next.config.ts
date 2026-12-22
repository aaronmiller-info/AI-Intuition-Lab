import type { NextConfig } from "next";

const config: NextConfig = {
  // The repo root holds no Next.js app, so don't let Next look for one there.
  turbopack: { root: import.meta.dirname },
  // Phones on the same Wi-Fi load the dev server by this computer's address.
  allowedDevOrigins: process.env.LAN_ADDRESS ? [process.env.LAN_ADDRESS] : [],
  devIndicators: false,
};

export default config;
