// @vitest-environment node
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { POST } from "@/app/api/restore/route";
import { getRedisClient } from "@/lib/redis";
import {
  createPgliteLedger,
  type PgliteLedger,
} from "@/__tests__/lib/credits/pglite-ledger-db";

let pg: PgliteLedger;

vi.mock("@/lib/credits/ledger-db", () => ({
  supabaseLedgerDb: () => pg.db,
}));

const replicate = vi.hoisted(() => ({
  create: vi.fn(),
  get: vi.fn(),
}));

vi.mock("replicate", () => ({
  default: function MockReplicate() {
    return { predictions: replicate };
  },
}));

const limiter = vi.hoisted(() => ({ limit: vi.fn() }));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    limit = limiter.limit;
  },
}));

const CLERK_ID = "user_pglite";
const RESTORED_URL = "https://replicate.delivery/restored.png";
const NO_CREDITS = "No credits available. Purchase more credits to continue.";
const RECORD_FAILED = "Failed to record restoration";

function signIn(userId: string | null = CLERK_ID) {
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<
    ReturnType<typeof auth>
  >);
}

function photo({
  name = "photo.jpg",
  type = "image/jpeg",
  bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
}: {
  name?: string;
  type?: string;
  bytes?: Uint8Array<ArrayBuffer>;
} = {}): File {
  return new File([bytes], name, { type });
}

function pngHeader({ width, height }: { width: number; height: number }) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function restoreRequest({
  file,
  originalFilename,
}: { file?: File; originalFilename?: string } = {}): NextRequest {
  const form = new FormData();
  if (file) form.append("file", file);
  if (originalFilename !== undefined)
    form.append("originalFilename", originalFilename);
  return new NextRequest("http://localhost/api/restore", {
    method: "POST",
    body: form,
  });
}

async function send(request: NextRequest = restoreRequest({ file: photo() })) {
  const response = await POST(request);
  return { status: response.status, body: (await response.json()) as unknown };
}

async function insertUser(balance: number) {
  await pg.query(
    "INSERT INTO users (clerk_user_id, email, paid_credits) VALUES ($1, 'pglite@example.com', $2)",
    [CLERK_ID, balance],
  );
}

async function balance(): Promise<number | undefined> {
  const [row] = await pg.query<{ paid_credits: number }>(
    "SELECT paid_credits FROM users WHERE clerk_user_id = $1",
    [CLERK_ID],
  );
  return row?.paid_credits;
}

async function restorations() {
  return pg.query<{ original_image_url: string; restored_image_url: string }>(
    "SELECT original_image_url, restored_image_url FROM restorations",
  );
}

function replicateSucceeds(output = RESTORED_URL) {
  replicate.create.mockResolvedValue({ id: "pred-1" });
  replicate.get.mockResolvedValue({ status: "succeeded", output });
}

beforeAll(async () => {
  pg = await createPgliteLedger();
}, 60_000);

afterAll(async () => {
  await pg.close();
});

beforeEach(async () => {
  await pg.query("TRUNCATE users CASCADE");
  vi.mocked(getRedisClient).mockReturnValue(null);
  replicate.create.mockReset();
  replicate.get.mockReset();
  limiter.limit.mockReset();
  signIn();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/restore on real SQL", () => {
  it("answers 401 to a caller with no session and touches nothing", async () => {
    signIn(null);
    await insertUser(3);

    expect(await send()).toEqual({
      status: 401,
      body: { success: false, error: "Unauthorized" },
    });
    expect(await balance()).toBe(3);
    expect(await restorations()).toHaveLength(0);
  });

  it("answers 429 when the rate limiter blocks the User", async () => {
    vi.mocked(getRedisClient).mockReturnValue(
      {} as ReturnType<typeof getRedisClient>,
    );
    limiter.limit.mockResolvedValue({ success: false, remaining: 0 });
    await insertUser(3);

    expect(await send()).toEqual({
      status: 429,
      body: {
        success: false,
        error: "Too many requests. Please wait a minute before trying again.",
      },
    });
    expect(limiter.limit).toHaveBeenCalledWith(CLERK_ID);
    expect(replicate.create).not.toHaveBeenCalled();
    expect(await balance()).toBe(3);
  });

  it("restores anyway when the rate limiter is down", async () => {
    vi.mocked(getRedisClient).mockReturnValue(
      {} as ReturnType<typeof getRedisClient>,
    );
    limiter.limit.mockRejectedValue(new Error("redis down"));
    replicateSucceeds();
    await insertUser(3);

    expect((await send()).status).toBe(200);
    expect(await balance()).toBe(2);
  });

  it.each([
    {
      name: "no file",
      request: () => restoreRequest(),
      error: "No file provided",
    },
    {
      name: "a GIF",
      request: () =>
        restoreRequest({ file: photo({ name: "a.gif", type: "image/gif" }) }),
      error: "Invalid file type. Supported: JPG, PNG, WebP",
    },
    {
      name: "a file over 10MB",
      request: () =>
        restoreRequest({
          file: photo({ bytes: new Uint8Array(10 * 1024 * 1024 + 1) }),
        }),
      error: "File too large. Maximum size: 10MB",
    },
    {
      name: "a PNG wider than 4000px",
      request: () =>
        restoreRequest({
          file: photo({
            name: "wide.png",
            type: "image/png",
            bytes: pngHeader({ width: 4001, height: 10 }),
          }),
        }),
      error: "Image dimensions 4001x10 exceed maximum 4000x4000",
    },
    {
      name: "an originalFilename over 200 characters",
      request: () =>
        restoreRequest({ file: photo(), originalFilename: "a".repeat(201) }),
      error: "Invalid form data",
    },
  ])("answers 400 to $name and touches nothing", async ({ request, error }) => {
    await insertUser(3);

    expect(await send(request())).toEqual({
      status: 400,
      body: { success: false, error },
    });
    expect(replicate.create).not.toHaveBeenCalled();
    expect(await balance()).toBe(3);
    expect(await restorations()).toHaveLength(0);
  });

  it("answers 403 at a Balance of 0, before the Restorer runs", async () => {
    await insertUser(0);

    expect(await send()).toEqual({
      status: 403,
      body: { success: false, error: NO_CREDITS, code: "no_credits" },
    });
    expect(replicate.create).not.toHaveBeenCalled();
    expect(await balance()).toBe(0);
    expect(await restorations()).toHaveLength(0);
  });

  it("answers 403 at a Balance of 0 even when SQL still reports a daily free credit", async () => {
    await insertUser(0);
    const [credits] = await pg.query<{ has_free_daily: boolean }>(
      "SELECT c.has_free_daily FROM users u, check_user_credits(u.id) c WHERE u.clerk_user_id = $1",
      [CLERK_ID],
    );
    expect(credits?.has_free_daily).toBe(true);

    expect(await send()).toEqual({
      status: 403,
      body: { success: false, error: NO_CREDITS, code: "no_credits" },
    });
    expect(replicate.create).not.toHaveBeenCalled();
    expect(await balance()).toBe(0);
    expect(await restorations()).toHaveLength(0);
  });

  it("answers 403 to a User with no row, before the Restorer runs", async () => {
    expect(await send()).toEqual({
      status: 403,
      body: { success: false, error: NO_CREDITS, code: "no_credits" },
    });
    expect(replicate.create).not.toHaveBeenCalled();
    expect(await restorations()).toHaveLength(0);
  });

  it("answers 503 when the Balance cannot be read, before the Restorer runs", async () => {
    await insertUser(3);
    await pg.query("ALTER TABLE users RENAME TO users_gone");
    try {
      expect(await send()).toEqual({
        status: 503,
        body: {
          success: false,
          error: "We couldn't check your credits. Please try again.",
          code: "balance_unknown",
        },
      });
    } finally {
      await pg.query("ALTER TABLE users_gone RENAME TO users");
    }
    expect(replicate.create).not.toHaveBeenCalled();
    expect(await balance()).toBe(3);
    expect(await restorations()).toHaveLength(0);
  });

  it.each([
    {
      name: "fails",
      prediction: { status: "failed", error: "model crashed" },
      error: "Restoration failed: model crashed",
    },
    {
      name: "is canceled",
      prediction: { status: "canceled" },
      error: "Restoration failed: canceled",
    },
    {
      name: "succeeds with no URL",
      prediction: { status: "succeeded", output: null },
      error: "Restoration failed: no output URL",
    },
  ])(
    "answers 500 and takes no Credit when Replicate $name",
    async ({ prediction, error }) => {
      replicate.create.mockResolvedValue({ id: "pred-1" });
      replicate.get.mockResolvedValue(prediction);
      await insertUser(3);

      expect(await send()).toEqual({
        status: 500,
        body: { success: false, error, code: "restore_failed" },
      });
      expect(await balance()).toBe(3);
      expect(await restorations()).toHaveLength(0);
    },
  );

  it("answers 500 and takes no Credit when Replicate cannot be reached", async () => {
    replicate.create.mockRejectedValue(new Error("fetch failed"));
    await insertUser(3);

    expect(await send()).toEqual({
      status: 500,
      body: { success: false, error: "fetch failed", code: "restore_failed" },
    });
    expect(await balance()).toBe(3);
    expect(await restorations()).toHaveLength(0);
  });

  it("answers 500 and takes no Credit when Replicate times out after 60 polls", async () => {
    replicate.create.mockResolvedValue({ id: "pred-1" });
    replicate.get.mockResolvedValue({ status: "processing" });
    await insertUser(3);
    vi.useFakeTimers({ toFake: ["setTimeout"] });

    let settled = false;
    const result = send().finally(() => {
      settled = true;
    });
    while (!settled) await vi.advanceTimersByTimeAsync(1000);

    expect(await result).toEqual({
      status: 500,
      body: {
        success: false,
        error: "Restoration timed out after 60 seconds",
        code: "restore_failed",
      },
    });
    expect(replicate.get).toHaveBeenCalledTimes(60);
    expect(await balance()).toBe(3);
    expect(await restorations()).toHaveLength(0);
  });

  it("restores, Charges one Credit and records one Restoration", async () => {
    replicateSucceeds();
    await insertUser(3);

    expect(
      await send(
        restoreRequest({ file: photo(), originalFilename: "grandma.jpg" }),
      ),
    ).toEqual({
      status: 200,
      body: {
        success: true,
        data: { restoredImageUrl: RESTORED_URL, remainingPaidCredits: 2 },
      },
    });
    expect(await balance()).toBe(2);
    expect(await restorations()).toEqual([
      {
        original_image_url: "ephemeral:grandma.jpg",
        restored_image_url: RESTORED_URL,
      },
    ]);
  });

  it("records the placeholder ephemeral:photo when no originalFilename is sent", async () => {
    replicateSucceeds();
    await insertUser(1);

    expect((await send()).status).toBe(200);
    expect(await balance()).toBe(0);
    expect(await restorations()).toEqual([
      {
        original_image_url: "ephemeral:photo",
        restored_image_url: RESTORED_URL,
      },
    ]);
  });

  it("sends the photo to Replicate as a data URL", async () => {
    replicateSucceeds();
    await insertUser(1);
    const bytes = new Uint8Array([1, 2, 3]);

    await send(restoreRequest({ file: photo({ type: "image/webp", bytes }) }));

    expect(replicate.create).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          img: `data:image/webp;base64,${Buffer.from(bytes).toString("base64")}`,
        }) as unknown,
      }),
    );
  });

  it("answers 500 Failed to record restoration when the Balance is spent while Replicate runs", async () => {
    replicate.create.mockResolvedValue({ id: "pred-1" });
    replicate.get.mockImplementation(async () => {
      await pg.query("UPDATE users SET paid_credits = 0");
      return { status: "succeeded", output: RESTORED_URL };
    });
    await insertUser(1);

    expect(await send()).toEqual({
      status: 500,
      body: { success: false, error: RECORD_FAILED, code: "charge_failed" },
    });
    expect(await balance()).toBe(0);
    expect(await restorations()).toHaveLength(0);
  });

  it("answers 500 Failed to record restoration when the User row is gone by the Charge", async () => {
    replicate.create.mockResolvedValue({ id: "pred-1" });
    replicate.get.mockImplementation(async () => {
      await pg.query("DELETE FROM users");
      return { status: "succeeded", output: RESTORED_URL };
    });
    await insertUser(1);

    expect(await send()).toEqual({
      status: 500,
      body: { success: false, error: RECORD_FAILED, code: "charge_failed" },
    });
    expect(await restorations()).toHaveLength(0);
  });
});

describe("known cost: two requests racing at a Balance of 1", () => {
  it("both pass the Balance check, Replicate runs twice, and only one is Charged", async () => {
    replicate.create.mockResolvedValue({ id: "pred-1" });
    replicate.get.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { status: "succeeded", output: RESTORED_URL };
    });
    await insertUser(1);

    const results = await Promise.all([send(), send()]);

    expect(results.toSorted((a, b) => a.status - b.status)).toEqual([
      {
        status: 200,
        body: {
          success: true,
          data: { restoredImageUrl: RESTORED_URL, remainingPaidCredits: 0 },
        },
      },
      {
        status: 500,
        body: { success: false, error: RECORD_FAILED, code: "charge_failed" },
      },
    ]);
    expect(replicate.create).toHaveBeenCalledTimes(2);
    expect(await balance()).toBe(0);
    expect(await restorations()).toHaveLength(1);
  });
});
