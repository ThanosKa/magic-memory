import { z } from "zod";
import type { RestorationResult } from "@/lib/restore/restoration";

const lenientString = z.string().optional().catch(undefined);

const failureReplySchema = z.object({
  success: z.literal(false),
  error: z.string(),
});

export const creditsDataSchema = z.object({
  paidCredits: z.number().int().min(0),
  hasFreeDaily: z.boolean(),
  totalCredits: z.number().int().min(0),
});

const creditsReplySchema = z.discriminatedUnion("success", [
  z.object({ success: z.literal(true), data: creditsDataSchema }),
  failureReplySchema,
]);

export type CreditsReply = z.infer<typeof creditsReplySchema>;

export type CreditsReading =
  | { status: "known"; credits: number }
  | { status: "failed"; message: string | null };

export function readCreditsReply({
  ok,
  body,
}: {
  ok: boolean;
  body: unknown;
}): CreditsReading {
  const reply = creditsReplySchema.safeParse(body);
  if (!reply.success) return { status: "failed", message: null };
  if (!reply.data.success)
    return { status: "failed", message: reply.data.error };
  if (!ok) return { status: "failed", message: null };
  return { status: "known", credits: reply.data.data.totalCredits };
}

type RestoreFailureCode = Exclude<RestorationResult["status"], "restored">;

const RESTORE_FAILURE_CODES = {
  no_credits: "no_credits",
  balance_unknown: "balance_unknown",
  restore_failed: "restore_failed",
  charge_failed: "charge_failed",
} as const satisfies { [Code in RestoreFailureCode]: Code };

export const restoreReplySchema = z.discriminatedUnion("success", [
  z.object({
    success: z.literal(true),
    data: z.object({
      restoredImageUrl: z.string(),
      remainingPaidCredits: z.number().int().min(0),
    }),
  }),
  failureReplySchema.extend({
    code: z.nativeEnum(RESTORE_FAILURE_CODES).optional().catch(undefined),
  }),
]);

export type RestoreReply = z.infer<typeof restoreReplySchema>;

export const checkoutReplySchema = z.object({
  url: z.string().optional().catch(undefined),
  error: lenientString,
});
