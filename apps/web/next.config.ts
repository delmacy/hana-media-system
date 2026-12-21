import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1", ...(process.env.CODEX_PREVIEW_HOST ? [process.env.CODEX_PREVIEW_HOST] : [])],
};
export default config;
