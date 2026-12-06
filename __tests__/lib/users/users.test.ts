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
import {
  asClerkUserId,
  createUsers,
  profileFromClerk,
  SIGNUP_CREDITS,
  type UserProfile,
  type UsersDb,
} from "@/lib/users";
import {
  createPgliteLedger,
  type PgliteLedger,
} from "@/__tests__/lib/credits/pglite-ledger-db";

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const NEW_ID = asClerkUserId("user_new");
const OLD_ID = asClerkUserId("user_old");

let pg: PgliteLedger;
const users = createUsers(() => pg.users);
const sendWelcomeEmail =
  vi.fn<(args: { to: string; name: string | null }) => Promise<unknown>>();

function profile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    clerkUserId: NEW_ID,
    email: "ada@example.com",
    name: "Ada Lovelace",
    imageUrl: "https://img.example/ada.png",
    emailVerified: true,
    ...overrides,
  };
}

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

async function insertRow(row: Partial<StoredRow> & { clerk_user_id: string }) {
  const [inserted] = await pg.query<{ id: string }>(
    "INSERT INTO users (clerk_user_id, email, name, profile_image, paid_credits) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [
      row.clerk_user_id,
      row.email ?? "ada@example.com",
      row.name ?? null,
      row.profile_image ?? null,
      row.paid_credits ?? 0,
    ],
  );
  if (!inserted) throw new Error("test row insert returned no row");
  return inserted.id;
}

async function withUsersTableGone(run: () => Promise<void>) {
  await pg.query("ALTER TABLE users RENAME TO users_away");
  try {
    await run();
  } finally {
    await pg.query("ALTER TABLE users_away RENAME TO users");
  }
}

beforeAll(async () => {
  pg = await createPgliteLedger();
}, 60_000);

afterAll(async () => {
  await pg.close();
});

beforeEach(async () => {
  await pg.query("TRUNCATE users CASCADE");
  sendWelcomeEmail.mockReset();
  sendWelcomeEmail.mockResolvedValue(undefined);
});

describe("profileFromClerk", () => {
  const address = (id: string, emailAddress: string, status: string) => ({
    id,
    emailAddress,
    verification: { status },
  });

  it("takes the primary address, not the first, and marks a verified primary as verified", () => {
    expect(
      profileFromClerk({
        clerkUserId: NEW_ID,
        clerkUser: {
          emailAddresses: [
            address("e1", "other@x.com", "unverified"),
            address("e2", "main@x.com", "verified"),
          ],
          primaryEmailAddressId: "e2",
          firstName: "Ada",
          lastName: "Lovelace",
          imageUrl: "https://img.example/ada.png",
        },
      }),
    ).toEqual({
      clerkUserId: NEW_ID,
      email: "main@x.com",
      name: "Ada Lovelace",
      imageUrl: "https://img.example/ada.png",
      emailVerified: true,
    });
  });

  it("marks an unverified primary as not verified", () => {
    const result = profileFromClerk({
      clerkUserId: NEW_ID,
      clerkUser: {
        emailAddresses: [address("e1", "main@x.com", "unverified")],
        primaryEmailAddressId: "e1",
        firstName: null,
        lastName: null,
      },
    });
    expect(result).toMatchObject({ email: "main@x.com", emailVerified: false });
  });

  it("falls back to the first address with no primary, and never calls it verified", () => {
    const result = profileFromClerk({
      clerkUserId: NEW_ID,
      clerkUser: {
        emailAddresses: [
          { emailAddress: "first@x.com", verification: { status: "verified" } },
        ],
        primaryEmailAddressId: null,
        firstName: null,
        lastName: null,
      },
    });
    expect(result).toEqual({
      clerkUserId: NEW_ID,
      email: "first@x.com",
      name: null,
      imageUrl: null,
      emailVerified: false,
    });
  });

  it("answers an empty email when Clerk has no address", () => {
    const result = profileFromClerk({
      clerkUserId: NEW_ID,
      clerkUser: {
        emailAddresses: [],
        firstName: "Ada",
        lastName: null,
      },
    });
    expect(result).toMatchObject({ email: "", name: "Ada" });
  });
});

describe("findUser", () => {
  it("answers found with the User id, email and Balance", async () => {
    const id = await insertRow({ clerk_user_id: NEW_ID, paid_credits: 7 });

    expect(await users.findUser(NEW_ID)).toEqual({
      status: "found",
      user: { id, email: "ada@example.com", paidCredits: 7 },
    });
  });

  it("answers missing when no row has the Clerk id", async () => {
    await insertRow({ clerk_user_id: OLD_ID });

    expect(await users.findUser(NEW_ID)).toEqual({ status: "missing" });
  });

  it("answers error, never missing, when the read fails", async () => {
    await withUsersTableGone(async () => {
      expect(await users.findUser(NEW_ID)).toMatchObject({ status: "error" });
    });
  });
});

describe("provisionUser", () => {
  it("creates the row with the Signup credit and sends one welcome email", async () => {
    const result = await users.provisionUser({
      profile: profile(),
      sendWelcomeEmail,
    });

    expect(result).toMatchObject({
      ok: true,
      outcome: "created",
      user: { email: "ada@example.com", paidCredits: SIGNUP_CREDITS },
    });
    expect(await rows()).toEqual([
      {
        clerk_user_id: NEW_ID,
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

  it("returns an existing row untouched and sends no email", async () => {
    await insertRow({
      clerk_user_id: NEW_ID,
      email: "stored@example.com",
      name: "Stored",
      paid_credits: 50,
    });
    const before = await rows();

    const result = await users.provisionUser({
      profile: profile(),
      sendWelcomeEmail,
    });

    expect(result).toMatchObject({
      ok: true,
      outcome: "already_existed",
      user: { email: "stored@example.com", paidCredits: 50 },
    });
    expect(await rows()).toEqual(before);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });

  it("answers already_existed when the email conflict is this Clerk id's own row, as when two Provisionings race", async () => {
    const racing: UsersDb = {
      ...pg.users,
      async insertIfAbsent(row) {
        await pg.users.insertIfAbsent(row);
        return { status: "email_taken" };
      },
    };

    const result = await createUsers(() => racing).provisionUser({
      profile: profile({ emailVerified: false }),
      sendWelcomeEmail,
    });

    expect(result).toMatchObject({ ok: true, outcome: "already_existed" });
    expect(await rows()).toEqual([
      expect.objectContaining({
        clerk_user_id: NEW_ID,
        paid_credits: SIGNUP_CREDITS,
      }),
    ]);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });

  it("gives one created and one already_existed, and one email, for two calls at once", async () => {
    const results = await Promise.all([
      users.provisionUser({ profile: profile(), sendWelcomeEmail }),
      users.provisionUser({ profile: profile(), sendWelcomeEmail }),
    ]);

    expect(results.map((r) => (r.ok ? r.outcome : r.message)).sort()).toEqual([
      "already_existed",
      "created",
    ]);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    expect(await rows()).toHaveLength(1);
  });

  it("re-links a row with the same verified email, keeping its Balance and sending no email", async () => {
    const id = await insertRow({
      clerk_user_id: OLD_ID,
      name: "Old name",
      profile_image: "https://img.example/old.png",
      paid_credits: 17,
    });

    const result = await users.provisionUser({
      profile: profile(),
      sendWelcomeEmail,
    });

    expect(result).toEqual({
      ok: true,
      outcome: "relinked",
      user: { id, email: "ada@example.com", paidCredits: 17 },
    });
    expect(await rows()).toEqual([
      {
        clerk_user_id: NEW_ID,
        email: "ada@example.com",
        name: "Ada Lovelace",
        profile_image: "https://img.example/ada.png",
        paid_credits: 17,
      },
    ]);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });

  it("keeps the stored name and image when the re-link brings none", async () => {
    await insertRow({
      clerk_user_id: OLD_ID,
      name: "Old name",
      profile_image: "https://img.example/old.png",
    });

    await users.provisionUser({
      profile: profile({ name: null, imageUrl: null }),
      sendWelcomeEmail,
    });

    expect(await rows()).toEqual([
      expect.objectContaining({
        clerk_user_id: NEW_ID,
        name: "Old name",
        profile_image: "https://img.example/old.png",
      }),
    ]);
  });

  describe.each<[string, Partial<UserProfile>]>([
    ["the email is not verified", { emailVerified: false }],
    ["the email is empty", { email: "" }],
  ])("never re-links when %s", (_label, overrides) => {
    it("fails, writes nothing and sends no email", async () => {
      await insertRow({
        clerk_user_id: OLD_ID,
        email: overrides.email ?? "ada@example.com",
        paid_credits: 17,
      });
      const before = await rows();

      const result = await users.provisionUser({
        profile: profile(overrides),
        sendWelcomeEmail,
      });

      expect(result).toEqual({
        ok: false,
        message:
          "Email belongs to another user and is not verified for re-linking",
      });
      expect(await rows()).toEqual(before);
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
    });
  });

  it("fails and sends no email when the database fails", async () => {
    await withUsersTableGone(async () => {
      const result = await users.provisionUser({
        profile: profile(),
        sendWelcomeEmail,
      });
      expect(result.ok).toBe(false);
    });
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });

  it("awaits the welcome email before it returns", async () => {
    let finished = false;
    sendWelcomeEmail.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      finished = true;
    });

    await users.provisionUser({ profile: profile(), sendWelcomeEmail });

    expect(finished).toBe(true);
  });

  it("still answers created when the welcome email throws", async () => {
    sendWelcomeEmail.mockRejectedValue(new Error("resend down"));

    const result = await users.provisionUser({
      profile: profile(),
      sendWelcomeEmail,
    });

    expect(result).toMatchObject({ ok: true, outcome: "created" });
  });
});

describe("updateProfile", () => {
  it("writes the email, name and image of that Clerk id's row only", async () => {
    await insertRow({ clerk_user_id: NEW_ID, paid_credits: 9 });
    await insertRow({ clerk_user_id: OLD_ID, email: "old@example.com" });

    const result = await users.updateProfile(
      profile({
        email: "new@example.com",
        name: "Ada King",
        imageUrl: null,
      }),
    );

    expect(result).toEqual({ status: "done" });
    expect(await rows()).toEqual([
      {
        clerk_user_id: NEW_ID,
        email: "new@example.com",
        name: "Ada King",
        profile_image: null,
        paid_credits: 9,
      },
      expect.objectContaining({
        clerk_user_id: OLD_ID,
        email: "old@example.com",
      }),
    ]);
  });

  it("answers error when the write fails", async () => {
    await withUsersTableGone(async () => {
      expect(await users.updateProfile(profile())).toMatchObject({
        status: "error",
      });
    });
  });
});

describe("deleteUser", () => {
  it("deletes that Clerk id's row and its Restorations", async () => {
    const id = await insertRow({ clerk_user_id: NEW_ID });
    await insertRow({ clerk_user_id: OLD_ID, email: "old@example.com" });
    await pg.query(
      "INSERT INTO restorations (user_id, original_image_url, restored_image_url) VALUES ($1, 'a', 'b')",
      [id],
    );

    expect(await users.deleteUser(NEW_ID)).toEqual({ status: "done" });
    expect((await rows()).map((row) => row.clerk_user_id)).toEqual([OLD_ID]);
    expect(await pg.query("SELECT id FROM restorations")).toEqual([]);
  });

  it("answers error when the delete fails", async () => {
    await withUsersTableGone(async () => {
      expect(await users.deleteUser(NEW_ID)).toMatchObject({
        status: "error",
      });
    });
  });
});
