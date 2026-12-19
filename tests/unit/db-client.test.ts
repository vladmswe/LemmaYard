// Only the pool that serves web requests (getDb) carries the client-side
// query timeout; createDb() for migrations, imports, the worker and tests
// has none, so long imports and lock waits are not cut off.
import { describe, expect, it, vi } from "vitest";

const created = vi.hoisted(() => [] as Record<string, unknown>[]);

vi.mock("pg", () => ({
  Pool: class {
    constructor(config: Record<string, unknown>) {
      created.push(config);
    }
    on() {}
  },
}));

vi.mock("@/server/env", () => ({
  getEnv: () => ({ DATABASE_URL: "postgres://u:p@localhost:5433/db", VERCEL: "1" }),
}));

import { createDb, getDb } from "@/server/db";

describe("database clients", () => {
  it("getDb(): keepalive and a 15 s query timeout", () => {
    getDb();
    expect(created.at(-1)).toMatchObject({ keepAlive: true, query_timeout: 15_000, max: 1 });
  });

  it("createDb(): keepalive, no query timeout", () => {
    createDb("postgres://u:p@localhost:5433/db");
    expect(created.at(-1)).toMatchObject({ keepAlive: true });
    expect(created.at(-1)).not.toHaveProperty("query_timeout");
  });
});
