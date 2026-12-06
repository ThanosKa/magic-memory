import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createCreditLedger } from "@/lib/credits/ledger";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  asClerkUserId,
  asUserId,
  createUsers,
  SIGNUP_CREDITS,
  type UserProfile,
} from "@/lib/users";

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

const ledger = createCreditLedger();
const URLS = {
  originalUrl: "ephemeral:photo.jpg",
  restoredUrl: "https://replicate.delivery/local/photo.png",
};

async function newUser(paidCredits: number) {
  const clerkUserId = asClerkUserId(`user_db_${randomUUID()}`);
  const { data, error } = await getSupabaseAdminClient()
    .from("users")
    .insert({
      clerk_user_id: clerkUserId,
      email: `${clerkUserId}@example.test`,
      paid_credits: paidCredits,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { clerkUserId, id: data.id };
}

async function balanceOf(clerkUserId: string) {
  const result = await ledger.balance(asClerkUserId(clerkUserId));
  if (!result.ok) throw new Error(result.reason);
  return result.paidCredits;
}

beforeAll(() => {
  const host = new URL(apiUrl).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Refusing to run against ${host}: not the local stack`);
  }
});

describe("seed", () => {
  it("has Users with a Balance of 0, 1 and many, and a re-linked User", async () => {
    expect(await balanceOf("user_seed_balance_0")).toBe(0);
    expect(await balanceOf("user_seed_balance_1")).toBe(1);
    expect(await balanceOf("user_seed_balance_many")).toBe(195);
    expect(await balanceOf("user_seed_relinked_new")).toBe(17);
  });

  it("has a Purchase for each Credit pack", async () => {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
    const { data, error } = await createClient(apiUrl, serviceKey)
      .from("purchases")
      .select("package_type")
      .overrideTypes<{ package_type: string }[], { merge: false }>();
    expect(error).toBeNull();
    const packs = new Set(data?.map((row) => row.package_type));
    expect(packs).toEqual(new Set(["starter", "growth", "premium"]));
  });
});

describe("credit ledger through the Data API", () => {
  it("answers user_not_found for an unknown Clerk id", async () => {
    expect(
      await ledger.balance(asClerkUserId(`user_db_${randomUUID()}`)),
    ).toEqual({ ok: false, reason: "user_not_found" });
  });

  it("lets one of two concurrent Charges through at a Balance of 1", async () => {
    const user = await newUser(1);

    const results = await Promise.all([
      ledger.chargeRestoration(user.clerkUserId, URLS),
      ledger.chargeRestoration(user.clerkUserId, URLS),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      { ok: false, reason: "no_credits" },
    ]);
    expect(await balanceOf(user.clerkUserId)).toBe(0);
  });

  it("grants a payment once when it is delivered twice", async () => {
    const user = await newUser(0);
    const purchase = {
      stripePaymentId: `pi_db_${randomUUID()}`,
      credits: 20,
      amountPaid: 999,
      packageType: "starter",
    };

    const first = await ledger.grantPurchase(asUserId(user.id), purchase);
    const second = await ledger.grantPurchase(asUserId(user.id), purchase);

    expect(first).toEqual({ ok: true, granted: true });
    expect(second).toEqual({ ok: true, granted: false });
    expect(await balanceOf(user.clerkUserId)).toBe(20);
  });

  it("refuses the credit functions to the public key", async () => {
    const anon = createClient(apiUrl, anonKey);
    const { error } = await anon.rpc("check_user_credits", {
      p_user_id: randomUUID(),
    });
    expect(error?.code).toBe("42501");
  });
});

describe("Provisioning through the Data API", () => {
  const users = createUsers();

  function newProfile(overrides: Partial<UserProfile> = {}): UserProfile {
    const clerkUserId = asClerkUserId(`user_db_${randomUUID()}`);
    return {
      clerkUserId,
      email: `${clerkUserId}@example.test`,
      name: "Race",
      imageUrl: null,
      emailVerified: false,
      ...overrides,
    };
  }

  it("creates one row with the Signup credit and sends one welcome email when two calls race", async () => {
    const profile = newProfile();
    const sendWelcomeEmail = vi.fn(() => Promise.resolve());

    const results = await Promise.all([
      users.provisionUser({ profile, sendWelcomeEmail }),
      users.provisionUser({ profile, sendWelcomeEmail }),
    ]);

    expect(results.map((r) => (r.ok ? r.outcome : r.message)).sort()).toEqual([
      "already_existed",
      "created",
    ]);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    expect(await balanceOf(profile.clerkUserId)).toBe(SIGNUP_CREDITS);
  });

  it("re-links a row with the same verified email and keeps its Balance", async () => {
    const old = await newUser(9);
    const profile = newProfile({
      email: `${old.clerkUserId}@example.test`,
      emailVerified: true,
    });

    const result = await users.provisionUser({
      profile,
      sendWelcomeEmail: () => Promise.resolve(),
    });

    expect(result).toMatchObject({ ok: true, outcome: "relinked" });
    expect(await balanceOf(profile.clerkUserId)).toBe(9);
    expect(await users.findUser(old.clerkUserId)).toEqual({
      status: "missing",
    });
  });

  it("updates the profile and deletes the row", async () => {
    const user = await newUser(4);
    const profile = newProfile({
      clerkUserId: user.clerkUserId,
      email: `new-${user.clerkUserId}@example.test`,
    });

    expect(await users.updateProfile(profile)).toEqual({ status: "done" });
    expect(await users.findUser(user.clerkUserId)).toEqual({
      status: "found",
      user: { id: user.id, email: profile.email, paidCredits: 4 },
    });

    expect(await users.deleteUser(user.clerkUserId)).toEqual({
      status: "done",
    });
    expect(await users.findUser(user.clerkUserId)).toEqual({
      status: "missing",
    });
  });
});
