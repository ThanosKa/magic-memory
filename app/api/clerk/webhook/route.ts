import { type NextRequest, NextResponse } from "next/server";
import { Webhook } from "svix";
import { z } from "zod";
import { sendWelcomeEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import {
  createUsers,
  isClerkUserId,
  profileFromClerk,
  type ClerkUserId,
} from "@/lib/users";

const clerkUserIdSchema = z
  .string()
  .refine((id): id is ClerkUserId => isClerkUserId(id));

const clerkUserSchema = z
  .object({
    id: clerkUserIdSchema,
    email_addresses: z.array(
      z.object({
        id: z.string().optional(),
        email_address: z.string().email(),
        verification: z.object({ status: z.string() }).nullish(),
      }),
    ),
    primary_email_address_id: z.string().nullish(),
    first_name: z.string().nullable(),
    last_name: z.string().nullable(),
    image_url: z.string().url().nullable(),
  })
  .transform((data) => ({
    id: data.id,
    profile: profileFromClerk({
      clerkUserId: data.id,
      clerkUser: {
        emailAddresses: data.email_addresses.map((address) => ({
          id: address.id,
          emailAddress: address.email_address,
          verification: address.verification,
        })),
        primaryEmailAddressId: data.primary_email_address_id,
        firstName: data.first_name,
        lastName: data.last_name,
        imageUrl: data.image_url,
      },
    }),
  }));

const clerkWebhookSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("user.created"), data: clerkUserSchema }),
  z.object({ type: z.literal("user.updated"), data: clerkUserSchema }),
  z.object({
    type: z.literal("user.deleted"),
    data: z.object({ id: clerkUserIdSchema }),
  }),
]);

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.CLERK_WEBHOOK_SECRET;

  if (!webhookSecret) {
    logger.error("CLERK_WEBHOOK_SECRET is not configured");
    return NextResponse.json(
      { success: false, error: "Webhook secret not configured" },
      { status: 500 },
    );
  }

  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    logger.warn("Missing svix headers in Clerk webhook");
    return NextResponse.json(
      { success: false, error: "Missing svix headers" },
      { status: 400 },
    );
  }

  const body = await request.text();

  try {
    const webhook = new Webhook(webhookSecret);
    const rawEvent = webhook.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });

    const parsedEvent = clerkWebhookSchema.safeParse(rawEvent);

    if (!parsedEvent.success) {
      logger.error(
        { errors: parsedEvent.error.flatten() },
        "Invalid Clerk webhook payload",
      );
      return NextResponse.json(
        { success: false, error: "Invalid payload" },
        { status: 400 },
      );
    }

    const event = parsedEvent.data;
    logger.info(
      { eventType: event.type, userId: event.data.id },
      "Clerk webhook received",
    );

    const users = createUsers();

    switch (event.type) {
      case "user.created": {
        const { id, profile } = event.data;
        const { email } = profile;

        const result = await users.provisionUser({
          profile,
          sendWelcomeEmail,
        });

        if (!result.ok) {
          logger.error(
            { error: result.message, userId: id },
            "Failed to create user in database",
          );
          return NextResponse.json(
            { success: false, error: "Failed to create user" },
            { status: 500 },
          );
        }

        if (result.outcome === "already_existed") {
          logger.info(
            { userId: id, email },
            "User already exists in database (duplicate webhook)",
          );
          break;
        }

        if (result.outcome === "relinked") {
          logger.warn(
            { userId: id, email },
            "Existing user row re-linked to new Clerk id",
          );
          break;
        }

        logger.info({ userId: id, email }, "User created in database");
        break;
      }

      case "user.updated": {
        const { id, profile } = event.data;

        const updated = await users.updateProfile(profile);

        if (updated.status === "error") {
          logger.error(
            { error: updated.message, userId: id },
            "Failed to update user in database",
          );
          return NextResponse.json(
            { success: false, error: "Failed to update user" },
            { status: 500 },
          );
        }

        logger.info({ userId: id }, "User updated in database");
        break;
      }

      case "user.deleted": {
        const { id } = event.data;

        const deleted = await users.deleteUser(id);

        if (deleted.status === "error") {
          logger.error(
            { error: deleted.message, userId: id },
            "Failed to delete user from database",
          );
          return NextResponse.json(
            { success: false, error: "Failed to delete user" },
            { status: 500 },
          );
        }

        logger.info(
          { userId: id },
          "User deleted from database (cascade will remove restorations)",
        );
        break;
      }
    }

    return NextResponse.json({ success: true, data: { received: true } });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    logger.error({ error: errorMessage }, "Clerk webhook processing failed");
    return NextResponse.json(
      { success: false, error: "Webhook processing failed" },
      { status: 400 },
    );
  }
}
