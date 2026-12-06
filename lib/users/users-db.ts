import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isUserId, type ClerkUserId, type UserId } from "./ids";

export type User = { id: UserId; email: string; paidCredits: number };

export type FindUserResult =
  | { status: "found"; user: User }
  | { status: "missing" }
  | { status: "error"; message: string };

export type NewUserRow = {
  clerkUserId: ClerkUserId;
  email: string;
  name: string | null;
  imageUrl: string | null;
  paidCredits: number;
};

export type InsertResult =
  | { status: "created"; user: User }
  | { status: "clerk_id_taken" }
  | { status: "email_taken" }
  | { status: "error"; message: string };

export type Relink = {
  email: string;
  clerkUserId: ClerkUserId;
  name?: string;
  imageUrl?: string;
};

export type RelinkResult =
  | { status: "relinked"; user: User }
  | { status: "error"; message: string };

export type ProfileUpdate = {
  clerkUserId: ClerkUserId;
  email: string;
  name: string | null;
  imageUrl: string | null;
};

export type WriteResult =
  | { status: "done" }
  | { status: "error"; message: string };

export type UsersDb = {
  findUser: (clerkUserId: ClerkUserId) => Promise<FindUserResult>;
  insertIfAbsent: (row: NewUserRow) => Promise<InsertResult>;
  relink: (relink: Relink) => Promise<RelinkResult>;
  updateProfile: (update: ProfileUpdate) => Promise<WriteResult>;
  deleteUser: (clerkUserId: ClerkUserId) => Promise<WriteResult>;
};

export const USER_COLUMNS = "id, email, paid_credits";

const userRowSchema = z
  .object({
    id: z.string().refine(isUserId),
    email: z.string(),
    paid_credits: z.number(),
  })
  .transform((row): User => ({
    id: row.id,
    email: row.email,
    paidCredits: row.paid_credits,
  }));

export function parseUserRow(row: unknown): User | null {
  const parsed = userRowSchema.safeParse(row);
  return parsed.success ? parsed.data : null;
}

export const UNPARSEABLE_ROW = "users row has an unexpected shape";

const UNIQUE_VIOLATION = "23505";
const EMAIL_INDEX = "users_email_key";

export function isEmailConflict(error: {
  code?: string;
  message: string;
}): boolean {
  return error.code === UNIQUE_VIOLATION && error.message.includes(EMAIL_INDEX);
}

function written(error: { message: string } | null): WriteResult {
  return error
    ? { status: "error", message: error.message }
    : { status: "done" };
}

export function supabaseUsersDb(supabase = getSupabaseAdminClient()): UsersDb {
  return {
    async findUser(clerkUserId) {
      const { data, error } = await supabase
        .from("users")
        .select(USER_COLUMNS)
        .eq("clerk_user_id", clerkUserId)
        .maybeSingle();

      if (error) return { status: "error", message: error.message };
      if (!data) return { status: "missing" };
      const user = parseUserRow(data);
      return user
        ? { status: "found", user }
        : { status: "error", message: UNPARSEABLE_ROW };
    },

    async insertIfAbsent({ clerkUserId, email, name, imageUrl, paidCredits }) {
      const { data, error } = await supabase
        .from("users")
        .upsert(
          {
            clerk_user_id: clerkUserId,
            email,
            name,
            profile_image: imageUrl,
            paid_credits: paidCredits,
          },
          { onConflict: "clerk_user_id", ignoreDuplicates: true },
        )
        .select(USER_COLUMNS)
        .maybeSingle();

      if (error) {
        return isEmailConflict(error)
          ? { status: "email_taken" }
          : { status: "error", message: error.message };
      }
      if (!data) return { status: "clerk_id_taken" };
      const user = parseUserRow(data);
      return user
        ? { status: "created", user }
        : { status: "error", message: UNPARSEABLE_ROW };
    },

    async relink({ email, clerkUserId, name, imageUrl }) {
      const { data, error } = await supabase
        .from("users")
        .update({
          clerk_user_id: clerkUserId,
          ...(name !== undefined && { name }),
          ...(imageUrl !== undefined && { profile_image: imageUrl }),
        })
        .eq("email", email)
        .select(USER_COLUMNS)
        .single();

      if (error) return { status: "error", message: error.message };
      const user = parseUserRow(data);
      return user
        ? { status: "relinked", user }
        : { status: "error", message: UNPARSEABLE_ROW };
    },

    async updateProfile({ clerkUserId, email, name, imageUrl }) {
      const { error } = await supabase
        .from("users")
        .update({ email, name, profile_image: imageUrl })
        .eq("clerk_user_id", clerkUserId);
      return written(error);
    },

    async deleteUser(clerkUserId) {
      const { error } = await supabase
        .from("users")
        .delete()
        .eq("clerk_user_id", clerkUserId);
      return written(error);
    },
  };
}
