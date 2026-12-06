import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { asClerkUserId, createUsers } from "@/lib/users";
import { logger } from "@/lib/logger";
import { parseRequestBody } from "@/lib/validations/utils";
import { createCheckoutRequestSchema } from "@/lib/validations/api";
import { CREDIT_PACKAGES } from "@/lib/constants";
import { checkoutMetadata } from "@/lib/billing/verify-checkout-session";
import Stripe from "stripe";

function getStripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }

  return new Stripe(secretKey, {
    // @ts-expect-error stripe-node types accept only the latest API version, see https://github.com/stripe/stripe-node#using-old-api-versions-with-typescript
    apiVersion: "2025-11-17.clover",
  });
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();

    if (!userId) {
      logger.warn({ userId: "anonymous" }, "Unauthorized checkout attempt");
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const parseResult = await parseRequestBody({
      request,
      schema: createCheckoutRequestSchema,
    });
    if (!parseResult.success) {
      logger.warn(
        { userId, error: "Invalid request body" },
        "Validation failed",
      );
      return parseResult.error;
    }

    const { packageType } = parseResult.data;
    const pkg = CREDIT_PACKAGES[packageType];

    if (!pkg?.priceId) {
      logger.error({ packageType }, "Missing Stripe price id for package");
      return NextResponse.json(
        { success: false, error: "Configuration error" },
        { status: 500 },
      );
    }

    logger.info(
      { userId, packageType, credits: pkg.credits, price: pkg.price },
      "Creating checkout session",
    );

    const found = await createUsers().findUser(asClerkUserId(userId));

    if (found.status === "error") {
      logger.error(
        { userId, error: found.message },
        "Failed to read user for checkout",
      );
      return NextResponse.json(
        {
          success: false,
          error: "We couldn't load your account. Please try again.",
        },
        { status: 503 },
      );
    }

    if (found.status === "missing") {
      logger.warn({ userId }, "User not found for checkout");
      return NextResponse.json(
        {
          success: false,
          error:
            "We couldn't find your account. Please refresh the page and try again, or contact support.",
        },
        { status: 404 },
      );
    }

    const { user } = found;
    const stripe = getStripeClient();
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price: pkg.priceId,
          quantity: 1,
        },
      ],
      mode: "payment",
      allow_promotion_codes: true,
      success_url: `${
        process.env.NEXT_PUBLIC_APP_URL || "https://magic-memory.dev"
      }/restore?success=true`,
      cancel_url: `${
        process.env.NEXT_PUBLIC_APP_URL || "https://magic-memory.dev"
      }/pricing?canceled=true`,
      customer_email: user.email,
      metadata: checkoutMetadata({
        userId: user.id,
        clerkUserId: userId,
        packageType,
        credits: pkg.credits,
        priceId: pkg.priceId,
      }),
    });

    logger.info(
      { userId, sessionId: session.id, packageType },
      "Checkout session created",
    );

    return NextResponse.json({ success: true, url: session.url });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    logger.error({ error: errorMessage }, "Failed to create checkout session");
    return NextResponse.json(
      { success: false, error: "Failed to create checkout session" },
      { status: 500 },
    );
  }
}
