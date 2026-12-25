import { defineConfig } from "vitest/config";
import path from "path";

const withDb = Boolean(process.env.TEST_DATABASE_URL);

/**
 * Coverage floors for the code that handles money, orders, permissions and customer messages
 * (`npm run test:coverage`). They sit just under today's numbers: coverage may go up, never down.
 * The order service and notification engine only run against a database, so their floors apply
 * when TEST_DATABASE_URL is set.
 */
const floors: Record<string, { lines: number; branches: number; functions: number; statements: number }> = {
  "src/lib/notification-rules.ts": { lines: 95, branches: 90, functions: 95, statements: 95 },
  "src/lib/ai-image-rules.ts": { lines: 94, branches: 88, functions: 93, statements: 92 },
  "src/lib/permissions.ts": { lines: 98, branches: 80, functions: 98, statements: 95 },
  "src/lib/pricing.ts": withDb
    ? { lines: 82, branches: 62, functions: 85, statements: 80 }
    : { lines: 70, branches: 55, functions: 75, statements: 70 },
  "src/lib/order-lifecycle.ts": withDb
    ? { lines: 85, branches: 70, functions: 72, statements: 77 }
    : { lines: 80, branches: 60, functions: 63, statements: 72 },
  ...(withDb
    ? {
        "src/lib/order-service.ts": { lines: 65, branches: 47, functions: 62, statements: 60 },
        "src/lib/notification-engine.ts": { lines: 82, branches: 69, functions: 73, statements: 75 },
      }
    : {}),
};

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    // The *.db.test.ts files share one disposable database and reset its tables, so with a database
    // configured the files run one after another (tests inside a file still exercise real concurrency).
    fileParallelism: !withDb,
    coverage: {
      provider: "v8",
      include: Object.keys(floors),
      reporter: ["text", "html"],
      thresholds: floors,
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
