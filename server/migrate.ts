import { SCHEMA_SQL } from "../shared/schema";
import type { SqlDb } from "./db";

export async function applySchema(db: SqlDb): Promise<void> {
  const statements = SCHEMA_SQL.replace(/--.*$/gm, "")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
  for (const statement of statements) await db.exec(statement);
  try {
    await db.exec("ALTER TABLE properties ADD COLUMN tem_foto INTEGER NOT NULL DEFAULT 0");
  } catch (error) {
    if (!/duplicate column/i.test(String(error))) throw error;
  }
}
