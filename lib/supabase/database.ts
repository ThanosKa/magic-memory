import type { LedgerFunction } from "@/lib/credits/ledger-db";

type UserRecord = {
  id: string;
  clerk_user_id: string;
  email: string;
  name: string | null;
  profile_image: string | null;
  paid_credits: number;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      users: {
        Row: UserRecord;
        Insert: Partial<UserRecord> &
          Pick<UserRecord, "clerk_user_id" | "email">;
        Update: Partial<UserRecord>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      [Name in LedgerFunction]: {
        Args: Record<string, unknown>;
        Returns: unknown;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
