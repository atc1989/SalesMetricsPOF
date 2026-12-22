import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the root: a stray package-lock.json in the home folder made Turbopack
  // treat C:\Users\<you> as the workspace and watch every project under it.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
