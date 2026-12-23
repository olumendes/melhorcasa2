import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import type { SqlDb } from "./db";

function nullify(params: unknown[] = []): unknown[] {
  return params.map((value) => (value === undefined ? null : value));
}

function wrap(database: DatabaseSync): SqlDb {
  return {
    all: async (sql, params = []) => database.prepare(sql).all(...nullify(params)) as never[],
    get: async (sql, params = []) => (database.prepare(sql).get(...nullify(params)) ?? undefined) as never,
    run: async (sql, params = []) => {
      database.prepare(sql).run(...nullify(params));
    },
    exec: async (sql) => {
      database.exec(sql);
    },
  };
}

export function openMemoryDatabase(): SqlDb {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  return wrap(database);
}

export function openFileDatabase(filename = path.join(process.cwd(), "data", "melhor-casa.sqlite")): SqlDb {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const database = new DatabaseSync(filename);
  database.exec("PRAGMA foreign_keys = ON");
  database.exec("PRAGMA journal_mode = WAL");
  return wrap(database);
}
