import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next 16 blocks dev assets from origins other than the one the server started on.
  // A fresh checkout is opened as localhost, 127.0.0.1 or the printed LAN address,
  // and all three must render; without this the page loads blank in dev.
  allowedDevOrigins: ["localhost", "127.0.0.1"],
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
