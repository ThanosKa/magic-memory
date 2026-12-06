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
import { createCreditLedger } from "@/lib/credits/ledger";
import { asClerkUserId } from "@/lib/users";
import { logger } from "@/lib/logger";
import { createRestoration } from "@/lib/restore/restoration";
import type { ReplicateClient } from "@/lib/restore/restorer";
import {
  createPgliteLedger,
  type PgliteLedger,
} from "@/__tests__/lib/credits/pglite-ledger-db";

const USER = asClerkUserId("user_restoration");
const RESTORED_URL = "https://replicate.delivery/restored.png";
const PHOTO = {
  bytes: Buffer.from([0xff, 0xd8, 0xff]),
  mimeType: "image/jpeg",
  filename: "grandma.jpg",
};

let pg: PgliteLedger;

const client = {
  predictions: {
    create: vi.fn<ReplicateClient["predictions"]["create"]>(),
    get: vi.fn<ReplicateClient["predictions"]["get"]>(),
  },
};

const restore = createRestoration({
  ledger: createCreditLedger(() => pg.db),
  restorer: { client, sleep: () => Promise.resolve(), maxAttempts: 3 },
});

async function insertUser(balance: number) {
  await pg.query(
    "INSERT INTO users (clerk_user_id, email, paid_credits) VALUES ($1, 'restoration@example.com', $2)",
    [USER, balance],
  );
}

async function balance(): Promise<number | undefined> {
  const [row] = await pg.query<{ paid_credits: number }>(
    "SELECT paid_credits FROM users WHERE clerk_user_id = $1",
    [USER],
  );
  return row?.paid_credits;
}

async function restorations() {
  return pg.query<{ original_image_url: string; restored_image_url: string }>(
    "SELECT original_image_url, restored_image_url FROM restorations",
  );
}

function replicateAnswers(
  prediction: Awaited<ReturnType<ReplicateClient["predictions"]["get"]>>,
) {
  client.predictions.create.mockResolvedValue({ id: "pred-1" });
  client.predictions.get.mockResolvedValue(prediction);
}

beforeAll(async () => {
  pg = await createPgliteLedger();
}, 60_000);

afterAll(async () => {
  await pg.close();
});

beforeEach(async () => {
  await pg.query("TRUNCATE users CASCADE");
  vi.clearAllMocks();
  client.predictions.create.mockReset();
  client.predictions.get.mockReset();
});

describe("a Restoration on real SQL", () => {
  it("restores, then Charges one Credit and records the ephemeral placeholder", async () => {
    replicateAnswers({ status: "succeeded", output: RESTORED_URL });
    await insertUser(3);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "restored",
      restoredImageUrl: RESTORED_URL,
      remainingCredits: 2,
    });
    expect(await balance()).toBe(2);
    expect(await restorations()).toEqual([
      {
        original_image_url: "ephemeral:grandma.jpg",
        restored_image_url: RESTORED_URL,
      },
    ]);
  });

  it("spends the last Credit", async () => {
    replicateAnswers({ status: "succeeded", output: RESTORED_URL });
    await insertUser(1);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "restored",
      restoredImageUrl: RESTORED_URL,
      remainingCredits: 0,
    });
    expect(await balance()).toBe(0);
  });

  it("sends the photo bytes and type to Replicate", async () => {
    replicateAnswers({ status: "succeeded", output: RESTORED_URL });
    await insertUser(1);

    await restore({ user: USER, photo: PHOTO });

    expect(client.predictions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          img: `data:image/jpeg;base64,${PHOTO.bytes.toString("base64")}`,
        }) as unknown,
      }),
    );
  });

  it("answers no_credits at a Balance of 0 without running the Restorer", async () => {
    await insertUser(0);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "no_credits",
    });
    expect(client.predictions.create).not.toHaveBeenCalled();
    expect(await restorations()).toHaveLength(0);
    expect(logger.warn).toHaveBeenCalledWith(
      { userId: USER, creditCheck: { ok: true, paidCredits: 0 } },
      "No paid credits available",
    );
  });

  it("answers no_credits to a User with no row without running the Restorer", async () => {
    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "no_credits",
    });
    expect(client.predictions.create).not.toHaveBeenCalled();
  });

  it("answers balance_unknown when the Balance cannot be read, without running the Restorer", async () => {
    await insertUser(3);
    await pg.query("ALTER TABLE users RENAME TO users_gone");
    try {
      expect(await restore({ user: USER, photo: PHOTO })).toEqual({
        status: "balance_unknown",
      });
    } finally {
      await pg.query("ALTER TABLE users_gone RENAME TO users");
    }
    expect(client.predictions.create).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER }),
      "Failed to check credits",
    );
  });

  it("answers restore_failed with the Restorer's message and takes no Credit", async () => {
    replicateAnswers({ status: "failed", error: "model crashed" });
    await insertUser(3);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "restore_failed",
      message: "Restoration failed: model crashed",
    });
    expect(await balance()).toBe(3);
    expect(await restorations()).toHaveLength(0);
  });

  it("answers restore_failed when Replicate never finishes", async () => {
    replicateAnswers({ status: "processing" });
    await insertUser(3);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "restore_failed",
      message: "Restoration timed out after 60 seconds",
    });
    expect(await balance()).toBe(3);
  });

  it("logs the cause of a failed Restorer call", async () => {
    client.predictions.create.mockRejectedValue(
      new Error("fetch failed", { cause: new Error("ECONNRESET") }),
    );
    await insertUser(3);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "restore_failed",
      message: "fetch failed",
    });
    expect(logger.error).toHaveBeenCalledWith(
      { userId: USER, error: "fetch failed", cause: "ECONNRESET" },
      "Restoration error",
    );
  });

  it.each([
    { cause: "socket hang up", logged: "socket hang up" },
    { cause: "", logged: undefined },
    { cause: null, logged: undefined },
    { cause: { code: 502 }, logged: '{"code":502}' },
  ])("logs a cause of $cause as $logged", async ({ cause, logged }) => {
    client.predictions.create.mockRejectedValue(
      new Error("fetch failed", { cause }),
    );
    await insertUser(3);

    await restore({ user: USER, photo: PHOTO });

    expect(logger.error).toHaveBeenCalledWith(
      { userId: USER, error: "fetch failed", cause: logged },
      "Restoration error",
    );
  });

  it("answers restore_failed with a fixed message when the Restorer throws a non-Error", async () => {
    client.predictions.create.mockRejectedValue("boom");
    await insertUser(3);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "restore_failed",
      message: "Failed to restore image",
    });
    expect(await balance()).toBe(3);
  });

  it("answers charge_failed when the Balance is spent while the Restorer runs", async () => {
    client.predictions.create.mockResolvedValue({ id: "pred-1" });
    client.predictions.get.mockImplementation(async () => {
      await pg.query("UPDATE users SET paid_credits = 0");
      return { status: "succeeded", output: RESTORED_URL };
    });
    await insertUser(1);

    expect(await restore({ user: USER, photo: PHOTO })).toEqual({
      status: "charge_failed",
    });
    expect(await balance()).toBe(0);
    expect(await restorations()).toHaveLength(0);
    expect(logger.error).toHaveBeenCalledWith(
      { userId: USER, error: "no_credits" },
      "Failed to deduct credit",
    );
  });

  it("answers charge_failed when the Charge cannot be written, and keeps the Balance", async () => {
    client.predictions.create.mockResolvedValue({ id: "pred-1" });
    client.predictions.get.mockImplementation(async () => {
      await pg.query("ALTER TABLE restorations RENAME TO restorations_gone");
      return { status: "succeeded", output: RESTORED_URL };
    });
    await insertUser(2);

    try {
      expect(await restore({ user: USER, photo: PHOTO })).toEqual({
        status: "charge_failed",
      });
    } finally {
      await pg.query("ALTER TABLE restorations_gone RENAME TO restorations");
    }
    expect(await balance()).toBe(2);
    expect(await restorations()).toHaveLength(0);
    expect(logger.error).toHaveBeenCalledWith(
      {
        userId: USER,
        error: expect.stringContaining("restorations") as unknown,
      },
      "Failed to deduct credit",
    );
  });
});
