import { logger } from "@/lib/logger";
import { createCreditLedger, type CreditLedger } from "@/lib/credits/ledger";
import type { ClerkUserId } from "@/lib/users";
import { restorePhoto, type RestorerDeps } from "@/lib/restore/restorer";

export type RestorationResult =
  | { status: "restored"; restoredImageUrl: string; remainingCredits: number }
  | { status: "no_credits" }
  | { status: "balance_unknown" }
  | { status: "restore_failed"; message: string }
  | { status: "charge_failed" };

export type RestorationRequest = {
  user: ClerkUserId;
  photo: { bytes: Buffer; mimeType: string; filename: string };
};

export function describeError(error: unknown): {
  message: string;
  cause: string | undefined;
} {
  if (!(error instanceof Error))
    return { message: "Failed to restore image", cause: undefined };
  return { message: error.message, cause: describeCause(error.cause) };
}

function describeCause(cause: unknown): string | undefined {
  if (cause === undefined || cause === null) return undefined;
  if (typeof cause === "string") return cause || undefined;
  if (cause instanceof Error) return cause.message;
  return JSON.stringify(cause);
}

export function createRestoration({
  ledger = createCreditLedger(),
  restorer = {},
}: { ledger?: CreditLedger; restorer?: RestorerDeps } = {}) {
  return async function restore({
    user,
    photo,
  }: RestorationRequest): Promise<RestorationResult> {
    const userId = user;
    const balance = await ledger.balance(user);

    if (!balance.ok && balance.reason === "db_error") {
      logger.error(
        { userId, error: balance.message },
        "Failed to check credits",
      );
      return { status: "balance_unknown" };
    }

    if (!balance.ok || balance.paidCredits <= 0) {
      logger.warn(
        { userId, creditCheck: balance },
        "No paid credits available",
      );
      return { status: "no_credits" };
    }

    logger.info({ userId }, "Starting AI restoration");

    let restoredImageUrl: string;
    try {
      restoredImageUrl = await restorePhoto({
        photo: { bytes: photo.bytes, mimeType: photo.mimeType },
        deps: restorer,
      });
    } catch (error) {
      const { message, cause } = describeError(error);
      logger.error({ userId, error: message, cause }, "Restoration error");
      return { status: "restore_failed", message };
    }

    logger.info({ userId }, "AI restoration complete");

    const charge = await ledger.chargeRestoration(user, {
      originalUrl: `ephemeral:${photo.filename}`,
      restoredUrl: restoredImageUrl,
    });

    if (!charge.ok) {
      const chargeError =
        charge.reason === "db_error" ? charge.message : charge.reason;
      logger.error({ userId, error: chargeError }, "Failed to deduct credit");
      return { status: "charge_failed" };
    }

    logger.info(
      { userId, restorationId: charge.restorationId },
      "Restoration completed successfully",
    );

    return {
      status: "restored",
      restoredImageUrl,
      remainingCredits: charge.remainingCredits,
    };
  };
}
