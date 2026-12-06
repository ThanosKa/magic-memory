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
import { sendWelcomeEmail } from "@/lib/email";
import { GET } from "@/app/api/credits/route";
import { POST } from "@/app/api/clerk/webhook/route";
import type { NextRequest } from "next/server";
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

const mockWebhookVerify = vi.fn();
vi.mock("svix", () => ({
  Webhook: function () {
    return { verify: mockWebhookVerify };
  },
}));

async function rowCount() {
  const [row] = await pg.query<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM users",
  );
  return row?.n;
}

function clerkHasUser() {
  vi.mocked(auth).mockResolvedValue({ userId: "user_new" } as Awaited<
    ReturnType<typeof auth>
  >);
  vi.mocked(clerkClient).mockResolvedValue({
    users: {
      getUser: vi.fn().mockResolvedValue({
        emailAddresses: [
          {
            id: "e1",
            emailAddress: "ada@example.com",
            verification: { status: "verified" },
          },
        ],
        primaryEmailAddressId: "e1",
        firstName: "Ada",
        lastName: "Lovelace",
      }),
    },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
}

function webhookRequest(): NextRequest {
  return {
    text: () => Promise.resolve("{}"),
    headers: new Headers({
      "svix-id": "m",
      "svix-timestamp": "1",
      "svix-signature": "v1,x",
    }),
  } as unknown as NextRequest;
}

const userCreated = {
  type: "user.created",
  data: {
    id: "user_new",
    email_addresses: [
      {
        id: "e1",
        email_address: "ada@example.com",
        verification: { status: "verified" },
      },
    ],
    primary_email_address_id: "e1",
    first_name: "Ada",
    last_name: "Lovelace",
    image_url: null,
  },
};

describe("the welcome email goes out from whichever path created the User", () => {
  const originalSecret = process.env.CLERK_WEBHOOK_SECRET;

  beforeAll(async () => {
    pg = await createPgliteLedger();
  }, 60_000);

  beforeEach(async () => {
    vi.clearAllMocks();
    await pg.query("TRUNCATE users CASCADE");
    process.env.CLERK_WEBHOOK_SECRET = "whsec_test";
  });

  afterAll(async () => {
    process.env.CLERK_WEBHOOK_SECRET = originalSecret;
    await pg.close();
  });

  it("GET /api/credits creating the User sends exactly one email, and a later user.created sends none", async () => {
    clerkHasUser();

    const credits = await GET();
    expect(credits.status).toBe(200);
    expect(await rowCount()).toBe(1);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    expect(sendWelcomeEmail).toHaveBeenCalledWith({
      to: "ada@example.com",
      name: "Ada Lovelace",
    });

    mockWebhookVerify.mockReturnValue(userCreated);
    const webhook = await POST(webhookRequest());
    expect(webhook.status).toBe(200);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
  });

  it("user.created winning the race sends one email, and a later GET /api/credits sends none", async () => {
    clerkHasUser();

    mockWebhookVerify.mockReturnValue(userCreated);
    await POST(webhookRequest());
    await GET();

    expect(await rowCount()).toBe(1);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    expect(sendWelcomeEmail).toHaveBeenCalledWith({
      to: "ada@example.com",
      name: "Ada Lovelace",
    });
  });
});
