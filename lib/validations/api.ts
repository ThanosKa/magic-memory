import { z } from "zod";

export const createCheckoutRequestSchema = z.object({
  packageType: z.enum(["starter", "growth", "premium"], {
    errorMap: () => ({ message: "Invalid package type" }),
  }),
});

export type CreateCheckoutRequest = z.infer<typeof createCheckoutRequestSchema>;
