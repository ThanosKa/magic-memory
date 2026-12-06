export const CREDIT_PACKS = {
  starter: {
    name: "Starter",
    credits: 20,
    price: 999,
    priceDisplay: "€9.99",
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_STARTER ?? "",
    description: "Best for occasional use",
    popular: false,
    features: [
      "20 photo restorations",
      "Credits never expire",
      "High-quality results",
      "Fast processing",
    ],
  },
  growth: {
    name: "Growth",
    credits: 60,
    price: 1999,
    priceDisplay: "€19.99",
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_GROWTH ?? "",
    description: "Best for regular users",
    popular: true,
    features: [
      "60 photo restorations",
      "Credits never expire",
      "High-quality results",
      "Fast processing",
      "Priority support",
    ],
  },
  premium: {
    name: "Premium",
    credits: 120,
    price: 2999,
    priceDisplay: "€29.99",
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_PREMIUM ?? "",
    description: "Best for professionals",
    popular: false,
    features: [
      "120 photo restorations",
      "Credits never expire",
      "High-quality results",
      "Fast processing",
      "Priority support",
    ],
  },
} as const;

export type CreditPackName = keyof typeof CREDIT_PACKS;

export function isCreditPackName(value: string): value is CreditPackName {
  return Object.hasOwn(CREDIT_PACKS, value);
}

export function perPhotoPrice(pkg: { price: number; credits: number }): string {
  return `€${(pkg.price / pkg.credits / 100).toFixed(2)}`;
}
