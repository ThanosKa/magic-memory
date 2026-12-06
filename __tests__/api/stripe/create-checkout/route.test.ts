// @vitest-environment node
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { logger } from "@/lib/logger";
import { POST } from "@/app/api/stripe/create-checkout/route";
import { CREDIT_PACKAGES } from "@/lib/constants";
import {
  createPgliteLedger,
  type PgliteLedger,
} from "@/__tests__/lib/credits/pglite-ledger-db";

let pg: PgliteLedger;

vi.mock("@clerk/nextjs/server");
vi.mock("@/lib/logger");
vi.mock("@/lib/users/users-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/users/users-db")>()),
  supabaseUsersDb: () => pg.users,
}));

const { mockStripeCheckoutCreate } = vi.hoisted(() => {
  return { mockStripeCheckoutCreate: vi.fn() };
});

vi.mock("stripe", () => {
  return {
    default: function () {
      return {
        checkout: {
          sessions: {
            create: mockStripeCheckoutCreate,
          },
        },
      };
    },
  };
});

function createMockRequest(body: Record<string, unknown>): NextRequest {
  return {
    json: () => Promise.resolve(body),
  } as unknown as NextRequest;
}

function signIn(userId: string | null = "user_123") {
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<
    ReturnType<typeof auth>
  >);
}

function withPriceId(packageType: "starter" | "growth", priceId: string) {
  const original = CREDIT_PACKAGES[packageType].priceId;
  Object.defineProperty(CREDIT_PACKAGES[packageType], "priceId", {
    value: priceId,
    writable: true,
    configurable: true,
  });
  return () =>
    Object.defineProperty(CREDIT_PACKAGES[packageType], "priceId", {
      value: original,
      writable: true,
      configurable: true,
    });
}

async function checkout(packageType: string) {
  const response = await POST(createMockRequest({ packageType }));
  return { status: response.status, body: (await response.json()) as unknown };
}

async function insertUser() {
  const [row] = await pg.query<{ id: string }>(
    "INSERT INTO users (clerk_user_id, email) VALUES ('user_123', 'ada@example.com') RETURNING id",
  );
  if (!row) throw new Error("test user insert returned no row");
  return row.id;
}

describe("POST /api/stripe/create-checkout", () => {
  const originalStripeSecret = process.env.STRIPE_SECRET_KEY;

  beforeAll(async () => {
    pg = await createPgliteLedger();
  }, 60_000);

  beforeEach(async () => {
    vi.clearAllMocks();
    await pg.query("TRUNCATE users CASCADE");
    mockStripeCheckoutCreate.mockReset();
    mockStripeCheckoutCreate.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
    });
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
  });

  afterAll(async () => {
    process.env.STRIPE_SECRET_KEY = originalStripeSecret;
    await pg.close();
  });

  it("returns 401 when not authenticated", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<
      ReturnType<typeof auth>
    >);

    const request = createMockRequest({ packageType: "starter" });
    const response = await POST(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(401);
    expect(data).toHaveProperty("success", false);
    expect(data).toHaveProperty("error", "Unauthorized");
  });

  it("returns 400 for invalid package type", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: "user_123" } as Awaited<
      ReturnType<typeof auth>
    >);

    const request = createMockRequest({ packageType: "invalid" });
    const response = await POST(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(400);
    expect(data).toHaveProperty("success", false);
  });

  it("returns 404 with today's text when the User has no row", async () => {
    signIn();
    const restore = withPriceId("starter", "price_starter");

    try {
      expect(await checkout("starter")).toEqual({
        status: 404,
        body: {
          success: false,
          error:
            "We couldn't find your account. Please refresh the page and try again, or contact support.",
        },
      });
    } finally {
      restore();
    }
    expect(mockStripeCheckoutCreate).not.toHaveBeenCalled();
  });

  it("returns 503, not 404, and logs the error when the User read fails", async () => {
    const logError = vi.spyOn(logger, "error");
    signIn();
    const restore = withPriceId("starter", "price_starter");
    await insertUser();
    await pg.query("ALTER TABLE users RENAME TO users_away");

    try {
      expect(await checkout("starter")).toEqual({
        status: 503,
        body: {
          success: false,
          error: "We couldn't load your account. Please try again.",
        },
      });
    } finally {
      await pg.query("ALTER TABLE users_away RENAME TO users");
      restore();
    }
    expect(mockStripeCheckoutCreate).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      { userId: "user_123", error: expect.any(String) },
      "Failed to read user for checkout",
    );
  });

  it("returns the checkout URL", async () => {
    signIn();
    const restore = withPriceId("starter", "price_starter");
    await insertUser();

    try {
      expect(await checkout("starter")).toEqual({
        status: 200,
        body: { success: true, url: "https://checkout.stripe.com/test" },
      });
    } finally {
      restore();
    }
  });

  it("puts the User id, Clerk id and email of the row on the session", async () => {
    signIn();
    const restore = withPriceId("growth", "price_growth");
    const userId = await insertUser();

    try {
      await checkout("growth");
    } finally {
      restore();
    }

    expect(mockStripeCheckoutCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer_email: "ada@example.com",
        metadata: expect.objectContaining({
          userId,
          clerkUserId: "user_123",
          packageType: "growth",
          credits: "60",
        }),
      }),
    );
  });
});
