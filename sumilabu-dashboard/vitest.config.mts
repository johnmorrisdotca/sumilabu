import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}", "next.config.test.ts"],
    environment: "node",
    environmentOptions: { jsdom: { url: "http://127.0.0.1:6530" } },
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx,mjs}", "next.config.ts"],
      exclude: ["**/*.test.*", "src/lib/auth/testSession.ts", "src/lib/board/memory{Cache,Prisma,Store}.ts", "src/lib/reports/memoryPrisma.ts"],
      reporter: ["text-summary", "html", "json-summary"],
      thresholds: { lines: 82, branches: 77, functions: 80, statements: 82 },
    },
  },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
});
