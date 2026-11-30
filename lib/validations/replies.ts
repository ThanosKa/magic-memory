import { z } from "zod";

const lenientString = z.string().optional().catch(undefined);

export const creditsReplySchema = z.object({
  success: z.boolean().optional().catch(undefined),
  data: z
    .object({
      totalCredits: z.number().optional().catch(undefined),
      freeResetTime: lenientString,
    })
    .optional()
    .catch(undefined),
  error: lenientString,
});

export type CreditsReply = z.infer<typeof creditsReplySchema>;

export const restoreReplySchema = z.object({
  success: z.boolean().optional().catch(undefined),
  data: z.object({ restoredImageUrl: z.string() }).optional().catch(undefined),
  error: lenientString,
});

export const checkoutReplySchema = z.object({
  url: z.string().optional().catch(undefined),
  error: lenientString,
});

export async function fetchCredits(url: string): Promise<CreditsReply> {
  const res = await fetch(url);
  const body: unknown = await res.json();
  return creditsReplySchema.parse(body);
}
