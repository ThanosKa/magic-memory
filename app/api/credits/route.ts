import { NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { sendWelcomeEmail } from "@/lib/email";
import { asClerkUserId, createUsers, profileFromClerk } from "@/lib/users";
import { logger } from "@/lib/logger";
import {
  creditsDataSchema,
  type CreditsReply,
} from "@/lib/validations/replies";

export async function GET() {
  try {
    const authResult = await auth();
    const userId = authResult?.userId;

    if (!userId) {
      logger.warn({ userId: "anonymous" }, "Unauthorized credits request");
      return NextResponse.json<CreditsReply>(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    logger.debug({ userId }, "Fetching user credits");

    const clerkUserId = asClerkUserId(userId);
    const users = createUsers();

    const found = await users.findUser(clerkUserId);
    let user = found.status === "found" ? found.user : null;

    if (found.status === "error") {
      logger.error(
        { userId, error: found.message },
        "Failed to read user from database",
      );
      return NextResponse.json<CreditsReply>(
        { success: false, error: "Failed to load credits. Please try again." },
        { status: 500 },
      );
    }

    if (!user) {
      logger.warn(
        { userId },
        "User not found in database, attempting to create",
      );

      try {
        const client = await clerkClient();
        const profile = profileFromClerk({
          clerkUserId,
          clerkUser: await client.users.getUser(userId),
        });
        const { email } = profile;

        if (!email) {
          logger.error(
            { userId },
            "User not found in database and no email from Clerk",
          );
          return NextResponse.json<CreditsReply>(
            {
              success: false,
              error: "User not found. Please contact support.",
            },
            { status: 404 },
          );
        }

        const provisioned = await users.provisionUser({
          profile,
          sendWelcomeEmail,
        });

        if (!provisioned.ok) {
          logger.error(
            { userId, error: provisioned.message },
            "Failed to create user",
          );
          return NextResponse.json<CreditsReply>(
            {
              success: false,
              error: "Failed to create user. Please contact support.",
            },
            { status: 500 },
          );
        }

        if (provisioned.outcome === "relinked") {
          logger.warn(
            { userId, email },
            "Existing user row re-linked to new Clerk id",
          );
        }
        user = provisioned.user;
        logger.info({ userId, email }, "User auto-created from Clerk");
      } catch (clerkError) {
        const errorMessage =
          clerkError instanceof Error ? clerkError.message : "Unknown error";
        logger.error(
          { userId, error: errorMessage },
          "Failed to fetch user from Clerk",
        );
        return NextResponse.json<CreditsReply>(
          {
            success: false,
            error: "Failed to fetch user details. Please contact support.",
          },
          { status: 500 },
        );
      }
    }

    const { paidCredits } = user;
    const hasFreeDaily = false;
    const totalCredits = paidCredits;

    logger.debug(
      { userId, paidCredits, source: "database" },
      "Credits fetched from database",
    );

    const responseData = {
      paidCredits,
      hasFreeDaily,
      totalCredits,
    };

    const validatedResponse = creditsDataSchema.safeParse(responseData);
    if (!validatedResponse.success) {
      logger.error(
        { userId, error: validatedResponse.error.message },
        "Internal data validation error",
      );
      return NextResponse.json<CreditsReply>(
        { success: false, error: "Internal data validation error" },
        { status: 500 },
      );
    }

    logger.info(
      { userId, totalCredits, paidCredits, hasFreeDaily },
      "Credits fetched successfully",
    );

    return NextResponse.json<CreditsReply>({
      success: true,
      data: validatedResponse.data,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    logger.error(
      { error: errorMessage },
      "Internal server error in GET /api/credits",
    );
    return NextResponse.json<CreditsReply>(
      { success: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
