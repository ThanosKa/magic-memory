import { z } from "zod";
import { isCreditPackName } from "@/lib/constants";

const invalidCreditPackName = { message: "Invalid package type" };

export const createCheckoutRequestSchema = z.object({
  packageType: z
    .string({ errorMap: () => invalidCreditPackName })
    .refine(isCreditPackName, invalidCreditPackName),
});
