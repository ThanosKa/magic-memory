import type { UsersDb } from "@/lib/users";
import {
  UNPARSEABLE_ROW,
  USER_COLUMNS,
  isEmailConflict,
  parseUserRow,
} from "@/lib/users/users-db";

type Query = (sql: string, params?: unknown[]) => Promise<unknown[]>;

function databaseError(error: unknown): { code?: string; message: string } {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : undefined;
  const message = error instanceof Error ? error.message : String(error);
  return code === undefined ? { message } : { code, message };
}

export function pgliteUsersDb(query: Query): UsersDb {
  async function write(sql: string, params: unknown[]) {
    try {
      await query(sql, params);
      return { status: "done" } as const;
    } catch (error) {
      return {
        status: "error",
        message: databaseError(error).message,
      } as const;
    }
  }

  return {
    async findUser(clerkUserId) {
      try {
        const [row] = await query(
          `SELECT ${USER_COLUMNS} FROM users WHERE clerk_user_id = $1`,
          [clerkUserId],
        );
        if (row === undefined) return { status: "missing" };
        const user = parseUserRow(row);
        return user
          ? { status: "found", user }
          : { status: "error", message: UNPARSEABLE_ROW };
      } catch (error) {
        return { status: "error", message: databaseError(error).message };
      }
    },

    async insertIfAbsent({ clerkUserId, email, name, imageUrl, paidCredits }) {
      try {
        const [row] = await query(
          `INSERT INTO users (clerk_user_id, email, name, profile_image, paid_credits)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (clerk_user_id) DO NOTHING
           RETURNING ${USER_COLUMNS}`,
          [clerkUserId, email, name, imageUrl, paidCredits],
        );
        if (row === undefined) return { status: "clerk_id_taken" };
        const user = parseUserRow(row);
        return user
          ? { status: "created", user }
          : { status: "error", message: UNPARSEABLE_ROW };
      } catch (error) {
        const failure = databaseError(error);
        return isEmailConflict(failure)
          ? { status: "email_taken" }
          : { status: "error", message: failure.message };
      }
    },

    async relink({ email, clerkUserId, name, imageUrl }) {
      try {
        const rows = await query(
          `UPDATE users
           SET clerk_user_id = $1,
               name = COALESCE($2, name),
               profile_image = COALESCE($3, profile_image)
           WHERE email = $4
           RETURNING ${USER_COLUMNS}`,
          [clerkUserId, name ?? null, imageUrl ?? null, email],
        );
        const user = rows.length === 1 ? parseUserRow(rows[0]) : null;
        return user
          ? { status: "relinked", user }
          : { status: "error", message: `Re-link matched ${rows.length} rows` };
      } catch (error) {
        return { status: "error", message: databaseError(error).message };
      }
    },

    updateProfile({ clerkUserId, email, name, imageUrl }) {
      return write(
        "UPDATE users SET email = $1, name = $2, profile_image = $3 WHERE clerk_user_id = $4",
        [email, name, imageUrl, clerkUserId],
      );
    },

    deleteUser(clerkUserId) {
      return write("DELETE FROM users WHERE clerk_user_id = $1", [clerkUserId]);
    },
  };
}
