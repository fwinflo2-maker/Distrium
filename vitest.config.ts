import { defineConfig } from "vitest/config";
import path from "node:path";

// Les critères d'acceptation s'exécutent sur une base MySQL locale réservée aux tests (nom finissant par « _test »).
const TEST_DB = process.env.ACCEPTANCE_DB ?? "mysql://root@localhost:3306/distrium_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "node_modules/server-only/empty.js") } },
  test: { include: ["src/**/*.test.ts"], testTimeout: 40_000,env: { DATABASE_URL: TEST_DB }, globalSetup: "src/lib/acceptance.test.setup.ts" },
});
