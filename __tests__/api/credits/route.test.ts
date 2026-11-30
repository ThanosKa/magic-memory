import { describe, it, expect, vi, beforeEach } from "vitest";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { GET } from "@/app/api/credits/route";
import { provisionUser } from "@/lib/users";

vi.mock("@clerk/nextjs/server");
vi.mock("@/lib/supabase/server");
vi.mock("@/lib/redis");
vi.mock("@/lib/logger");
vi.mock("@/lib/users", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/users")>();
  return { ...actual, provisionUser: vi.fn(actual.provisionUser) };
});

function mockClerkUserWithoutEmail() {
  return vi.mocked(clerkClient).mockResolvedValue({
    users: {
      getUser: vi.fn().mockResolvedValue({
        emailAddresses: [],
        firstName: null,
        lastName: null,
      }),
    },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
}

function mockClerkUserWithEmail() {
  return vi.mocked(clerkClient).mockResolvedValue({
    users: {
      getUser: vi.fn().mockResolvedValue({
        emailAddresses: [{ emailAddress: "a@b.c" }],
        firstName: null,
        lastName: null,
      }),
    },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
}

function mockSupabaseWithUser(user: { paid_credits: number } | null) {
  return {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi
            .fn()
            .mockResolvedValue(
              user ? { data: user, error: null } : { data: null, error: null },
            ),
        }),
      }),
    }),
  };
}

function mockSupabaseWithReadError(message: string) {
  const readResult = { data: null, error: { message } };
  const writeChain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi
      .fn()
      .mockResolvedValue({ data: { paid_credits: 1 }, error: null }),
    maybeSingle: vi
      .fn()
      .mockResolvedValue({ data: { paid_credits: 1 }, error: null }),
  };
  const table = {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue(readResult),
        maybeSingle: vi.fn().mockResolvedValue(readResult),
      }),
    }),
    insert: vi.fn().mockReturnValue(writeChain),
    upsert: vi.fn().mockReturnValue(writeChain),
    update: vi.fn().mockReturnValue(writeChain),
  };
  return { supabase: { from: vi.fn().mockReturnValue(table) }, table };
}

describe("GET /api/credits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when not authenticated", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<
      ReturnType<typeof auth>
    >);

    const response = await GET();
    const data: unknown = await response.json();

    expect(response.status).toBe(401);
    expect(data).toHaveProperty("success", false);
    expect(data).toHaveProperty("error", "Unauthorized");
  });

  it("returns 404 when user not found in database and Clerk has no email", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: "user_123" } as Awaited<
      ReturnType<typeof auth>
    >);

    vi.mocked(getSupabaseAdminClient).mockReturnValue(
      mockSupabaseWithUser(null) as unknown as ReturnType<
        typeof getSupabaseAdminClient
      >,
    );

    mockClerkUserWithoutEmail();

    const response = await GET();
    const data: unknown = await response.json();

    expect(response.status).toBe(404);
    expect(data).toHaveProperty("success", false);
    expect(data).toHaveProperty(
      "error",
      expect.stringContaining("User not found"),
    );
  });

  it("returns 500 and writes nothing when the User read fails", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: "user_123" } as Awaited<
      ReturnType<typeof auth>
    >);

    const { supabase, table } = mockSupabaseWithReadError("fetch failed");
    vi.mocked(getSupabaseAdminClient).mockReturnValue(
      supabase as unknown as ReturnType<typeof getSupabaseAdminClient>,
    );

    mockClerkUserWithEmail();
    const logError = vi.spyOn(logger, "error");

    const response = await GET();
    const data: unknown = await response.json();

    expect(data).toEqual({
      success: false,
      error: "Failed to load credits. Please try again.",
    });
    expect(response.status).toBe(500);
    expect(clerkClient).not.toHaveBeenCalled();
    expect(table.insert).not.toHaveBeenCalled();
    expect(table.upsert).not.toHaveBeenCalled();
    expect(table.update).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      { userId: "user_123", error: "fetch failed" },
      "Failed to read user from database",
    );
  });

  it("returns paid credits only — hasFreeDaily is always false", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: "user_123" } as Awaited<
      ReturnType<typeof auth>
    >);

    vi.mocked(getSupabaseAdminClient).mockReturnValue(
      mockSupabaseWithUser({ paid_credits: 50 }) as unknown as ReturnType<
        typeof getSupabaseAdminClient
      >,
    );

    const response = await GET();
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("success", true);
    expect(data).toHaveProperty("data.paidCredits", 50);
    expect(data).toHaveProperty("data.hasFreeDaily", false);
    expect(data).toHaveProperty("data.totalCredits", 50);
  });

  it("returns 0 credits for a user with paid_credits = 0", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: "user_123" } as Awaited<
      ReturnType<typeof auth>
    >);

    vi.mocked(getSupabaseAdminClient).mockReturnValue(
      mockSupabaseWithUser({ paid_credits: 0 }) as unknown as ReturnType<
        typeof getSupabaseAdminClient
      >,
    );

    const response = await GET();
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("data.paidCredits", 0);
    expect(data).toHaveProperty("data.hasFreeDaily", false);
    expect(data).toHaveProperty("data.totalCredits", 0);
  });

  describe("Provisioning from the Clerk user", () => {
    function clerkWith(primaryStatus: string) {
      vi.mocked(clerkClient).mockResolvedValue({
        users: {
          getUser: vi.fn().mockResolvedValue({
            emailAddresses: [
              {
                id: "e1",
                emailAddress: "other@b.c",
                verification: { status: "unverified" },
              },
              {
                id: "e2",
                emailAddress: "a@b.c",
                verification: { status: primaryStatus },
              },
            ],
            primaryEmailAddressId: "e2",
            firstName: null,
            lastName: null,
          }),
        },
      } as unknown as Awaited<ReturnType<typeof clerkClient>>);
    }

    async function load() {
      vi.mocked(auth).mockResolvedValue({ userId: "user_123" } as Awaited<
        ReturnType<typeof auth>
      >);
      vi.mocked(getSupabaseAdminClient).mockReturnValue(
        mockSupabaseWithUser(null) as unknown as ReturnType<
          typeof getSupabaseAdminClient
        >,
      );
      vi.mocked(provisionUser).mockResolvedValueOnce({
        ok: true,
        user: {
          id: "u1",
          clerk_user_id: "user_123",
          email: "a@b.c",
          paid_credits: 1,
        },
        outcome: "created",
      });
      await GET();
    }

    it("uses the primary address, not the first, and marks a verified one", async () => {
      clerkWith("verified");
      await load();
      expect(provisionUser).toHaveBeenCalledWith(
        expect.objectContaining({
          profile: expect.objectContaining({
            email: "a@b.c",
            emailVerified: true,
          }),
        }),
      );
    });

    it("marks an unverified primary address as not verified", async () => {
      clerkWith("unverified");
      await load();
      expect(provisionUser).toHaveBeenCalledWith(
        expect.objectContaining({
          profile: expect.objectContaining({
            email: "a@b.c",
            emailVerified: false,
          }),
        }),
      );
    });
  });
});
