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
import { auth, clerkClient } from "@clerk/nextjs/server";
import { logger } from "@/lib/logger";
import { sendWelcomeEmail } from "@/lib/email";
import { GET } from "@/app/api/credits/route";
import { SIGNUP_CREDITS } from "@/lib/users";
import {
  createPgliteLedger,
  type PgliteLedger,
} from "@/__tests__/lib/credits/pglite-ledger-db";

let pg: PgliteLedger;

vi.mock("@clerk/nextjs/server");
vi.mock("@/lib/logger");
vi.mock("@/lib/email", () => ({ sendWelcomeEmail: vi.fn() }));
vi.mock("@/lib/users/users-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/users/users-db")>()),
  supabaseUsersDb: () => pg.users,
}));

const CLERK_ID = "user_123";

function signIn(userId: string | null = CLERK_ID) {
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<
    ReturnType<typeof auth>
  >);
}

function clerkHas(user: {
  emailAddresses: {
    id: string;
    emailAddress: string;
    verification: { status: string };
  }[];
  primaryEmailAddressId?: string;
}) {
  const getUser = vi.fn().mockResolvedValue({
    firstName: "Ada",
    lastName: null,
    imageUrl: null,
    primaryEmailAddressId: null,
    ...user,
  });
  vi.mocked(clerkClient).mockResolvedValue({
    users: { getUser },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
}

async function load() {
  const response = await GET();
  return { status: response.status, body: (await response.json()) as unknown };
}

async function insertRow(clerkUserId: string, paidCredits: number) {
  await pg.query(
    "INSERT INTO users (clerk_user_id, email, paid_credits) VALUES ($1, 'a@b.c', $2)",
    [clerkUserId, paidCredits],
  );
}

async function rows() {
  return pg.query<{ clerk_user_id: string; paid_credits: number }>(
    "SELECT clerk_user_id, paid_credits FROM users",
  );
}

beforeAll(async () => {
  pg = await createPgliteLedger();
}, 60_000);

afterAll(async () => {
  await pg.close();
});

beforeEach(async () => {
  vi.clearAllMocks();
  await pg.query("TRUNCATE users CASCADE");
  signIn();
});

describe("GET /api/credits", () => {
  it("returns 401 when not authenticated", async () => {
    signIn(null);

    expect(await load()).toEqual({
      status: 401,
      body: { success: false, error: "Unauthorized" },
    });
  });

  it("returns the Balance of the User's row", async () => {
    await insertRow(CLERK_ID, 50);

    expect(await load()).toEqual({
      status: 200,
      body: {
        success: true,
        data: { paidCredits: 50, hasFreeDaily: false, totalCredits: 50 },
      },
    });
    expect(clerkClient).not.toHaveBeenCalled();
  });

  it("returns a Balance of 0 as 0", async () => {
    await insertRow(CLERK_ID, 0);

    expect(await load()).toMatchObject({
      status: 200,
      body: { data: { paidCredits: 0, totalCredits: 0 } },
    });
  });

  it("returns 500, never calls Clerk and writes nothing when the User read fails", async () => {
    const logError = vi.spyOn(logger, "error");
    await pg.query("ALTER TABLE users RENAME TO users_away");
    try {
      expect(await load()).toEqual({
        status: 500,
        body: {
          success: false,
          error: "Failed to load credits. Please try again.",
        },
      });
    } finally {
      await pg.query("ALTER TABLE users_away RENAME TO users");
    }
    expect(clerkClient).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
    expect(logError).toHaveBeenCalledWith(
      { userId: CLERK_ID, error: expect.any(String) },
      "Failed to read user from database",
    );
  });

  describe("Provisioning when the row is missing", () => {
    it("returns 404 and writes nothing when Clerk has no email", async () => {
      clerkHas({ emailAddresses: [] });

      expect(await load()).toEqual({
        status: 404,
        body: {
          success: false,
          error: "User not found. Please contact support.",
        },
      });
      expect(await rows()).toEqual([]);
    });

    it("creates the row with the Signup credit and sends one welcome email to the primary address", async () => {
      clerkHas({
        emailAddresses: [
          {
            id: "e1",
            emailAddress: "other@b.c",
            verification: { status: "verified" },
          },
          {
            id: "e2",
            emailAddress: "main@b.c",
            verification: { status: "unverified" },
          },
        ],
        primaryEmailAddressId: "e2",
      });

      expect(await load()).toMatchObject({
        status: 200,
        body: { data: { paidCredits: SIGNUP_CREDITS } },
      });
      expect(await rows()).toEqual([
        { clerk_user_id: CLERK_ID, paid_credits: SIGNUP_CREDITS },
      ]);
      expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
      expect(sendWelcomeEmail).toHaveBeenCalledWith({
        to: "main@b.c",
        name: "Ada",
      });
    });

    it("re-links a row whose email is the verified primary address, keeping its Balance", async () => {
      await insertRow("user_old", 17);
      clerkHas({
        emailAddresses: [
          {
            id: "e1",
            emailAddress: "a@b.c",
            verification: { status: "verified" },
          },
        ],
        primaryEmailAddressId: "e1",
      });

      expect(await load()).toMatchObject({
        status: 200,
        body: { data: { paidCredits: 17 } },
      });
      expect(await rows()).toEqual([
        { clerk_user_id: CLERK_ID, paid_credits: 17 },
      ]);
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it("returns 500 and leaves the row alone when the primary address is not verified", async () => {
      await insertRow("user_old", 17);
      clerkHas({
        emailAddresses: [
          {
            id: "e1",
            emailAddress: "a@b.c",
            verification: { status: "unverified" },
          },
        ],
        primaryEmailAddressId: "e1",
      });

      expect(await load()).toEqual({
        status: 500,
        body: {
          success: false,
          error: "Failed to create user. Please contact support.",
        },
      });
      expect(await rows()).toEqual([
        { clerk_user_id: "user_old", paid_credits: 17 },
      ]);
    });

    it("returns 500 when Clerk fails", async () => {
      vi.mocked(clerkClient).mockRejectedValue(new Error("clerk down"));

      expect(await load()).toEqual({
        status: 500,
        body: {
          success: false,
          error: "Failed to fetch user details. Please contact support.",
        },
      });
    });
  });
});
