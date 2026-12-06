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
import type { NextRequest } from "next/server";
import { POST } from "@/app/api/clerk/webhook/route";
import { sendWelcomeEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { SIGNUP_CREDITS } from "@/lib/users";
import {
  createPgliteLedger,
  type PgliteLedger,
} from "@/__tests__/lib/credits/pglite-ledger-db";

let pg: PgliteLedger;

vi.mock("@/lib/logger");
vi.mock("@/lib/email", () => ({ sendWelcomeEmail: vi.fn() }));
vi.mock("@/lib/users/users-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/users/users-db")>()),
  supabaseUsersDb: () => pg.users,
}));

const mockWebhookVerify = vi.fn();

vi.mock("svix", () => ({
  Webhook: function () {
    return { verify: mockWebhookVerify };
  },
}));

const CLERK_ID = "user_123";

function webhookRequest(headers?: Record<string, string>): NextRequest {
  return {
    text: () => Promise.resolve("{}"),
    headers: new Headers(
      headers ?? {
        "svix-id": "msg_123",
        "svix-timestamp": "1234567890",
        "svix-signature": "v1,abc123",
      },
    ),
  } as unknown as NextRequest;
}

async function deliver(event: unknown) {
  mockWebhookVerify.mockReturnValue(event);
  const response = await POST(webhookRequest());
  return { status: response.status, body: (await response.json()) as unknown };
}

const address = (id: string, email: string, status: string) => ({
  id,
  email_address: email,
  verification: { status },
});

function clerkUser(overrides: Record<string, unknown> = {}) {
  return {
    id: CLERK_ID,
    email_addresses: [address("e1", "ada@example.com", "verified")],
    primary_email_address_id: "e1",
    first_name: "Ada",
    last_name: "Lovelace",
    image_url: "https://img.example/ada.png",
    ...overrides,
  };
}

const created = (overrides?: Record<string, unknown>) => ({
  type: "user.created",
  data: clerkUser(overrides),
});

const updated = (overrides?: Record<string, unknown>) => ({
  type: "user.updated",
  data: clerkUser(overrides),
});

type StoredRow = {
  clerk_user_id: string;
  email: string;
  name: string | null;
  profile_image: string | null;
  paid_credits: number;
};

async function rows(): Promise<StoredRow[]> {
  return pg.query<StoredRow>(
    "SELECT clerk_user_id, email, name, profile_image, paid_credits FROM users ORDER BY clerk_user_id",
  );
}

async function insertRow(row: {
  clerk_user_id: string;
  email?: string;
  paid_credits?: number;
}) {
  await pg.query(
    "INSERT INTO users (clerk_user_id, email, name, paid_credits) VALUES ($1, $2, 'Stored', $3)",
    [row.clerk_user_id, row.email ?? "ada@example.com", row.paid_credits ?? 0],
  );
}

async function withUsersTableGone(run: () => Promise<void>) {
  await pg.query("ALTER TABLE users RENAME TO users_away");
  try {
    await run();
  } finally {
    await pg.query("ALTER TABLE users_away RENAME TO users");
  }
}

describe("POST /api/clerk/webhook", () => {
  const originalWebhookSecret = process.env.CLERK_WEBHOOK_SECRET;

  beforeAll(async () => {
    pg = await createPgliteLedger();
  }, 60_000);

  beforeEach(async () => {
    vi.clearAllMocks();
    mockWebhookVerify.mockReset();
    await pg.query("TRUNCATE users CASCADE");
    process.env.CLERK_WEBHOOK_SECRET = "whsec_test123";
  });

  afterAll(async () => {
    process.env.CLERK_WEBHOOK_SECRET = originalWebhookSecret;
    await pg.close();
  });

  it("returns 400 for missing svix headers", async () => {
    const response = await POST(webhookRequest({}));

    expect(response.status).toBe(400);
    expect(await response.json()).toHaveProperty(
      "error",
      "Missing svix headers",
    );
  });

  it("returns 400 for an invalid signature", async () => {
    mockWebhookVerify.mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(400);
    expect(await response.json()).toHaveProperty(
      "error",
      "Webhook processing failed",
    );
  });

  it("returns 400 for an event whose id is not a Clerk id", async () => {
    expect(await deliver(created({ id: "u1" }))).toEqual({
      status: 400,
      body: { success: false, error: "Invalid payload" },
    });
    expect(await rows()).toEqual([]);
  });

  describe("user.created", () => {
    it("creates the row with the Signup credit and sends one welcome email", async () => {
      expect(await deliver(created())).toEqual({
        status: 200,
        body: { success: true, data: { received: true } },
      });
      expect(await rows()).toEqual([
        {
          clerk_user_id: CLERK_ID,
          email: "ada@example.com",
          name: "Ada Lovelace",
          profile_image: "https://img.example/ada.png",
          paid_credits: SIGNUP_CREDITS,
        },
      ]);
      expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
      expect(sendWelcomeEmail).toHaveBeenCalledWith({
        to: "ada@example.com",
        name: "Ada Lovelace",
      });
    });

    it("stores no name when Clerk has none", async () => {
      await deliver(
        created({ first_name: null, last_name: null, image_url: null }),
      );

      expect(await rows()).toEqual([
        expect.objectContaining({ name: null, profile_image: null }),
      ]);
    });

    it("uses the primary address, not the first", async () => {
      await deliver(
        created({
          email_addresses: [
            address("e1", "other@x.com", "verified"),
            address("e2", "main@x.com", "unverified"),
          ],
          primary_email_address_id: "e2",
        }),
      );

      expect(await rows()).toEqual([
        expect.objectContaining({ email: "main@x.com" }),
      ]);
    });

    it("answers 200, writes nothing and sends no email when the row already exists", async () => {
      await insertRow({ clerk_user_id: CLERK_ID, paid_credits: 50 });
      const before = await rows();

      expect((await deliver(created())).status).toBe(200);
      expect(await rows()).toEqual(before);
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it("re-links a row with the same verified primary email, keeping its Balance", async () => {
      const logWarn = vi.spyOn(logger, "warn");
      await insertRow({ clerk_user_id: "user_old", paid_credits: 17 });

      expect((await deliver(created())).status).toBe(200);
      expect(await rows()).toEqual([
        expect.objectContaining({
          clerk_user_id: CLERK_ID,
          name: "Ada Lovelace",
          paid_credits: 17,
        }),
      ]);
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
      expect(logWarn).toHaveBeenCalledWith(
        { userId: CLERK_ID, email: "ada@example.com" },
        "Existing user row re-linked to new Clerk id",
      );
    });

    it("answers 500 and leaves the row alone when the primary address is not verified", async () => {
      await insertRow({ clerk_user_id: "user_old", paid_credits: 17 });
      const before = await rows();

      expect(
        await deliver(
          created({
            email_addresses: [address("e1", "ada@example.com", "unverified")],
          }),
        ),
      ).toEqual({
        status: 500,
        body: { success: false, error: "Failed to create user" },
      });
      expect(await rows()).toEqual(before);
    });

    it("answers 500 so Clerk retries when the database fails", async () => {
      await withUsersTableGone(async () => {
        expect(await deliver(created())).toEqual({
          status: 500,
          body: { success: false, error: "Failed to create user" },
        });
      });
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
    });
  });

  describe("user.updated", () => {
    it("writes the primary address, name and image, and leaves the Balance alone", async () => {
      await insertRow({
        clerk_user_id: CLERK_ID,
        email: "old@example.com",
        paid_credits: 9,
      });

      const result = await deliver(
        updated({
          email_addresses: [
            address("e1", "other@x.com", "verified"),
            address("e2", "main@x.com", "verified"),
          ],
          primary_email_address_id: "e2",
          first_name: "Jane",
          last_name: "Smith",
          image_url: null,
        }),
      );

      expect(result).toEqual({
        status: 200,
        body: { success: true, data: { received: true } },
      });
      expect(await rows()).toEqual([
        {
          clerk_user_id: CLERK_ID,
          email: "main@x.com",
          name: "Jane Smith",
          profile_image: null,
          paid_credits: 9,
        },
      ]);
    });

    it("answers 500 so Clerk retries when the database fails", async () => {
      await withUsersTableGone(async () => {
        expect(await deliver(updated())).toEqual({
          status: 500,
          body: { success: false, error: "Failed to update user" },
        });
      });
    });
  });

  describe("user.deleted", () => {
    it("deletes the row", async () => {
      await insertRow({ clerk_user_id: CLERK_ID });
      await insertRow({ clerk_user_id: "user_other", email: "o@x.com" });

      const result = await deliver({
        type: "user.deleted",
        data: { id: CLERK_ID },
      });

      expect(result.status).toBe(200);
      expect((await rows()).map((row) => row.clerk_user_id)).toEqual([
        "user_other",
      ]);
    });

    it("answers 500 so Clerk retries when the database fails", async () => {
      await withUsersTableGone(async () => {
        expect(
          await deliver({ type: "user.deleted", data: { id: CLERK_ID } }),
        ).toEqual({
          status: 500,
          body: { success: false, error: "Failed to delete user" },
        });
      });
    });
  });
});
