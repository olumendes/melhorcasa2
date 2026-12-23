import { describe, expect, it } from "vitest";
import type { D1Like } from "./db";
import { handlePagesRequest } from "./pages";

function fakeDb() {
  const calls: string[] = [];
  const db: D1Like = {
    prepare(sql: string) {
      calls.push(sql);
      return {
        bind() {
          return {
            async all() {
              return { results: [] };
            },
            async first() {
              return null;
            },
            async run() {
              return {};
            },
          };
        },
      };
    },
  };
  return { db, calls };
}

describe("binding do banco por requisição", () => {
  it("não reaproveita o banco da primeira chamada", async () => {
    const first = fakeDb();
    const second = fakeDb();
    const request = new Request("http://localhost/api/health");
    await handlePagesRequest({ request, env: { DB: first.db } });
    await handlePagesRequest({ request, env: { DB: second.db } });
    expect(first.calls.length).toBeGreaterThan(0);
    expect(second.calls.length).toBeGreaterThan(0);
  });
});
