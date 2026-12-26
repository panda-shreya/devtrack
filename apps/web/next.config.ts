import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const useStandalone = process.env.NEXT_OUTPUT_STANDALONE === "true";

const nextConfig: NextConfig = {
  ...(useStandalone
    ? {
        output: "standalone" as const,
        outputFileTracingRoot: path.resolve(__dirname, "../.."),
      }
    : {}),
  transpilePackages: ["@devtrack/shared"],
};

export default nextConfig;
