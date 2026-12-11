import { execFileSync } from "node:child_process";

import { browserDatabaseUrl } from "./fixtures";

// Explicit URLs keep schema setup on the disposable database even if a local .env exists.
export default function setupDatabase() {
  const sql = execFileSync("pnpm", [
    "exec", "prisma", "migrate", "diff", "--from-url", browserDatabaseUrl,
    "--to-schema-datamodel", "prisma/schema.prisma", "--script",
  ]);
  execFileSync("pnpm", ["exec", "prisma", "db", "execute", "--url", browserDatabaseUrl, "--stdin"], { input: sql });
}
