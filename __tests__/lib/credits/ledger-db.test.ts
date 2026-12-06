import { describe, it, expect, vi, beforeEach } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { createCreditLedger } from "@/lib/credits/ledger";
import { supabaseLedgerDb } from "@/lib/credits/ledger-db";
import { asClerkUserId, asUserId } from "@/lib/users";

vi.mock("@/lib/supabase/server");
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

type Lookup = {
  data: { id: string; email: string; paid_credits: number } | null;
  error: { message: string } | null;
};
const ROW = {
  id: "3f2b8c1e-5a4d-4e7a-9b6c-1d2e3f4a5b6c",
  email: "a@b.c",
  paid_credits: 3,
};
type RpcAnswer = { data: unknown; error: { message: string } | null };

function fakeAdminClient(
  lookup: Lookup,
  rpcAnswer: RpcAnswer = { data: null, error: null },
) {
  const maybeSingle = vi.fn().mockResolvedValue(lookup);
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  const rpc = vi.fn().mockResolvedValue(rpcAnswer);
  vi.mocked(getSupabaseAdminClient).mockReturnValue({
    from,
    rpc,
  } as unknown as ReturnType<typeof getSupabaseAdminClient>);
  return { from, select, eq, rpc };
}

describe("supabaseLedgerDb", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("finds the User by clerk_user_id", async () => {
    const client = fakeAdminClient({
      data: ROW,
      error: null,
    });

    await expect(
      supabaseLedgerDb().findUser(asClerkUserId("user_123")),
    ).resolves.toEqual({
      status: "found",
      user: {
        id: "3f2b8c1e-5a4d-4e7a-9b6c-1d2e3f4a5b6c",
        email: "a@b.c",
        paidCredits: 3,
      },
    });
    expect(client.from).toHaveBeenCalledWith("users");
    expect(client.eq).toHaveBeenCalledWith("clerk_user_id", "user_123");
  });

  it("answers missing when no row has the Clerk id", async () => {
    fakeAdminClient({ data: null, error: null });

    await expect(
      supabaseLedgerDb().findUser(asClerkUserId("user_123")),
    ).resolves.toEqual({ status: "missing" });
  });

  it("answers error, never missing, when the lookup fails", async () => {
    fakeAdminClient({ data: null, error: { message: "connection reset" } });

    await expect(
      supabaseLedgerDb().findUser(asClerkUserId("user_123")),
    ).resolves.toEqual({ status: "error", message: "connection reset" });
  });

  it("calls the SQL function through rpc and answers the error message", async () => {
    const client = fakeAdminClient(
      { data: null, error: null },
      { data: null, error: { message: "RPC error" } },
    );

    const answer = await supabaseLedgerDb().call("check_user_credits", {
      p_user_id: "user-uuid",
    });

    expect(answer).toEqual({ data: null, error: "RPC error" });
    expect(client.rpc).toHaveBeenCalledWith("check_user_credits", {
      p_user_id: "user-uuid",
    });
  });
});

describe("createCreditLedger() on the Supabase adapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("grants through the admin client's rpc with today's arguments", async () => {
    const client = fakeAdminClient(
      { data: null, error: null },
      { data: true, error: null },
    );

    const result = await createCreditLedger().grantPurchase(
      asUserId("3f2b8c1e-5a4d-4e7a-9b6c-1d2e3f4a5b6c"),
      {
        stripePaymentId: "pi_123",
        credits: 20,
        amountPaid: 999,
        packageType: "starter",
      },
    );

    expect(result).toEqual({ ok: true, granted: true });
    expect(client.rpc).toHaveBeenCalledWith("grant_purchase_credits", {
      p_user_id: "3f2b8c1e-5a4d-4e7a-9b6c-1d2e3f4a5b6c",
      p_stripe_payment_id: "pi_123",
      p_credits: 20,
      p_amount_paid: 999,
      p_package_type: "starter",
    });
  });

  it("obtains one admin client per operation, as the old functions do", async () => {
    const client = fakeAdminClient(
      { data: ROW, error: null },
      { data: [{ paid_credits: 3 }], error: null },
    );
    const ledger = createCreditLedger();

    await expect(ledger.balance(asClerkUserId("user_123"))).resolves.toEqual({
      ok: true,
      paidCredits: 3,
    });
    expect(getSupabaseAdminClient).toHaveBeenCalledTimes(1);
    expect(client.rpc).toHaveBeenCalledWith("check_user_credits", {
      p_user_id: "3f2b8c1e-5a4d-4e7a-9b6c-1d2e3f4a5b6c",
    });

    await ledger.balance(asClerkUserId("user_123"));
    expect(getSupabaseAdminClient).toHaveBeenCalledTimes(2);
  });
});

describe("the LedgerDb seam stays internal", () => {
  const ROOT = path.resolve(__dirname, "../../..");

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return sourceFiles(full);
      return /\.tsx?$/.test(name) ? [full] : [];
    });
  }

  it("is not imported from app/ or components/", () => {
    const importers = ["app", "components"]
      .flatMap((dir) => sourceFiles(path.join(ROOT, dir)))
      .filter((file) =>
        readFileSync(file, "utf8").includes("credits/ledger-db"),
      )
      .map((file) => path.relative(ROOT, file));

    expect(importers).toEqual([]);
  });
});
