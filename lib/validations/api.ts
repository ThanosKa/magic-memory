import { z } from "zod";
import { isPackageType } from "@/lib/constants";

const invalidPackageType = { message: "Invalid package type" };

export const createCheckoutRequestSchema = z.object({
  packageType: z
    .string({ errorMap: () => invalidPackageType })
    .refine(isPackageType, invalidPackageType),
});
