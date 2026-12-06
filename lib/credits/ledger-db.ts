import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { supabaseUsersDb, type UsersDb } from "@/lib/users/users-db";

export type LedgerFunction =
  | "check_user_credits"
  | "deduct_credit_and_record_restoration"
  | "grant_purchase_credits";

export type LedgerDb = {
  findUser: UsersDb["findUser"];
  call(
    fn: LedgerFunction,
    args: Record<string, unknown>,
  ): Promise<{ data: unknown; error: string | null }>;
};

export function supabaseLedgerDb(): LedgerDb {
  const supabase = getSupabaseAdminClient();

  return {
    findUser: supabaseUsersDb(supabase).findUser,

    async call(fn, args) {
      const { data, error } = await supabase.rpc(fn, args);
      return { data, error: error ? error.message : null };
    },
  };
}
