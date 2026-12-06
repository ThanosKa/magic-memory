import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { LedgerDb, LedgerFunction } from "@/lib/credits/ledger-db";
import type { UsersDb } from "@/lib/users";
import { pgliteUsersDb } from "@/__tests__/lib/users/pglite-users-db";

const SCRIPTS_DIR = path.resolve(__dirname, "../../../scripts");

const SUPABASE_STUBS = readFileSync(
  path.join(SCRIPTS_DIR, "db/supabase-stubs.sql"),
  "utf8",
);

const SCALAR_FUNCTIONS: ReadonlySet<LedgerFunction> = new Set([
  "grant_purchase_credits",
]);

export type PgliteLedger = {
  db: LedgerDb;
  users: UsersDb;
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
  close(): Promise<void>;
};

export async function createPgliteLedger(): Promise<PgliteLedger> {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STUBS);

  const files = readdirSync(SCRIPTS_DIR)
    .filter((name) => /^\d{3}_.*\.sql$/.test(name))
    .sort();
  for (const file of files) {
    await pg.exec(readFileSync(path.join(SCRIPTS_DIR, file), "utf8"));
  }

  const query = async <T>(sql: string, params: unknown[] = []) =>
    (await pg.query<T>(sql, params)).rows;

  const users = pgliteUsersDb(query);

  const db: LedgerDb = {
    findUser: users.findUser,

    async call(fn, args) {
      const names = Object.keys(args);
      const named = names.map((name, i) => `${name} => $${i + 1}`).join(", ");
      const scalar = SCALAR_FUNCTIONS.has(fn);
      const sql = scalar
        ? `SELECT ${fn}(${named}) AS result`
        : `SELECT * FROM ${fn}(${named})`;
      try {
        const rows = await query<Record<string, unknown>>(
          sql,
          names.map((name) => args[name]),
        );
        return { data: scalar ? rows[0]?.result : rows, error: null };
      } catch (error) {
        return {
          data: null,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  };

  return { db, users, query, close: () => pg.close() };
}
