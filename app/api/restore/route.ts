import { type NextRequest, NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { Ratelimit } from "@upstash/ratelimit";
import { getRedisClient } from "@/lib/redis";
import { logger } from "@/lib/logger";
import { createRestoration, describeError } from "@/lib/restore/restoration";
import { asClerkUserId } from "@/lib/credits/ledger";
import type { RestoreReply } from "@/lib/validations/replies";

const restore = createRestoration();

function getRateLimiter() {
  const redis = getRedisClient();
  if (!redis) return null;

  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, "1 m"),
    // oxlint-disable-next-line local/no-comments -- Cloudflare Workers cancel work still running after the response
    // Analytics writes run after the response and Workers cancel them without ctx.waitUntil: https://developers.cloudflare.com/workers/runtime-apis/context/#waituntil
    analytics: false,
    prefix: "ratelimit:restore",
  });
}

const MAX_IMAGE_DIMENSION = 4000;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const restoreFormDataSchema = z.object({
  originalFilename: z.string().trim().min(1).max(200).default("photo"),
});

async function validateImageDimensions(
  buffer: Buffer,
): Promise<{ valid: boolean; error?: string }> {
  if (buffer[0] === 0x89 && buffer[1] === 0x50) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
      return {
        valid: false,
        error: `Image dimensions ${width}x${height} exceed maximum ${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION}`,
      };
    }
    return { valid: true };
  }

  return { valid: true };
}

export async function POST(request: NextRequest) {
  noStore();

  let userId: string | null = null;

  try {
    const authResult = await auth();
    userId = authResult.userId;

    if (!userId) {
      logger.warn({ userId: "anonymous" }, "Unauthorized restoration attempt");
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const rateLimiter = getRateLimiter();
    if (rateLimiter) {
      try {
        const { success, remaining } = await rateLimiter.limit(userId);
        if (!success) {
          logger.warn({ userId, remaining }, "Rate limit exceeded");
          return NextResponse.json(
            {
              success: false,
              error:
                "Too many requests. Please wait a minute before trying again.",
            },
            { status: 429 },
          );
        }
      } catch (redisErr) {
        logger.warn(
          {
            userId,
            error:
              redisErr instanceof Error ? redisErr.message : String(redisErr),
          },
          "Rate limiter unavailable, skipping",
        );
      }
    }

    const formData = await request.formData();
    const file = formData.get("file");

    const originalFilenameRaw = formData.get("originalFilename");
    const parsedForm = restoreFormDataSchema.safeParse({
      originalFilename:
        typeof originalFilenameRaw === "string"
          ? originalFilenameRaw
          : undefined,
    });

    if (!parsedForm.success) {
      logger.warn(
        { userId, errors: parsedForm.error.flatten() },
        "Invalid restore form data",
      );
      return NextResponse.json(
        { success: false, error: "Invalid form data" },
        { status: 400 },
      );
    }

    const { originalFilename } = parsedForm.data;

    if (!(file instanceof File)) {
      logger.warn({ userId }, "No file provided");
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400 },
      );
    }

    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      logger.warn({ userId, fileType: file.type }, "Invalid file type");
      return NextResponse.json(
        {
          success: false,
          error: "Invalid file type. Supported: JPG, PNG, WebP",
        },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      logger.warn({ userId, fileSize: file.size }, "File too large");
      return NextResponse.json(
        { success: false, error: "File too large. Maximum size: 10MB" },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const dimensionCheck = await validateImageDimensions(buffer);
    if (!dimensionCheck.valid) {
      logger.warn(
        { userId, error: dimensionCheck.error },
        "Image dimensions exceeded",
      );
      return NextResponse.json(
        { success: false, error: dimensionCheck.error },
        { status: 400 },
      );
    }

    logger.info(
      { userId, fileSize: file.size, fileType: file.type },
      "Restoration request received",
    );

    const result = await restore({
      user: asClerkUserId(userId),
      photo: {
        bytes: buffer,
        mimeType: file.type,
        filename: originalFilename,
      },
    });

    switch (result.status) {
      case "restored":
        return NextResponse.json<RestoreReply>({
          success: true,
          data: {
            restoredImageUrl: result.restoredImageUrl,
            remainingPaidCredits: result.remainingCredits,
          },
        });
      case "no_credits":
        return NextResponse.json<RestoreReply>(
          {
            success: false,
            error: "No credits available. Purchase more credits to continue.",
            code: result.status,
          },
          { status: 403 },
        );
      case "balance_unknown":
        return NextResponse.json<RestoreReply>(
          {
            success: false,
            error: "We couldn't check your credits. Please try again.",
            code: result.status,
          },
          { status: 503 },
        );
      case "restore_failed":
        return NextResponse.json<RestoreReply>(
          { success: false, error: result.message, code: result.status },
          { status: 500 },
        );
      case "charge_failed":
        return NextResponse.json<RestoreReply>(
          {
            success: false,
            error: "Failed to record restoration",
            code: result.status,
          },
          { status: 500 },
        );
      default: {
        const _exhaustive: never = result;
        return _exhaustive;
      }
    }
  } catch (error) {
    const { message, cause } = describeError(error);
    logger.error({ userId, error: message, cause }, "Restoration error");

    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
