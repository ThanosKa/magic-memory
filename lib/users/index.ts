import { logger } from "@/lib/logger";
import type { ClerkUserId } from "./ids";
import {
  supabaseUsersDb,
  type FindUserResult,
  type User,
  type UsersDb,
  type WriteResult,
} from "./users-db";

export {
  asClerkUserId,
  asUserId,
  isClerkUserId,
  isUserId,
  type ClerkUserId,
  type UserId,
} from "./ids";
export type { FindUserResult, User, UsersDb, WriteResult } from "./users-db";

export const SIGNUP_CREDITS = 1;

export type ClerkUser = {
  emailAddresses: readonly {
    id?: string;
    emailAddress: string;
    verification?: { status: string } | null;
  }[];
  primaryEmailAddressId?: string | null;
  firstName: string | null;
  lastName: string | null;
  imageUrl?: string | null;
};

export type UserProfile = {
  clerkUserId: ClerkUserId;
  email: string;
  name: string | null;
  imageUrl: string | null;
  emailVerified: boolean;
};

export type WelcomeEmailSender = (args: {
  to: string;
  name: string | null;
}) => Promise<unknown>;

export type ProvisionOutcome = "created" | "already_existed" | "relinked";

export type ProvisionResult =
  | { ok: true; user: User; outcome: ProvisionOutcome }
  | { ok: false; message: string };

export type Users = {
  findUser(clerkUserId: ClerkUserId): Promise<FindUserResult>;
  provisionUser(args: {
    profile: UserProfile;
    sendWelcomeEmail: WelcomeEmailSender;
  }): Promise<ProvisionResult>;
  updateProfile(profile: UserProfile): Promise<WriteResult>;
  deleteUser(clerkUserId: ClerkUserId): Promise<WriteResult>;
};

export function profileFromClerk({
  clerkUserId,
  clerkUser,
}: {
  clerkUserId: ClerkUserId;
  clerkUser: ClerkUser;
}): UserProfile {
  const { emailAddresses, primaryEmailAddressId, firstName, lastName } =
    clerkUser;
  const primary =
    primaryEmailAddressId == null
      ? undefined
      : emailAddresses.find((address) => address.id === primaryEmailAddressId);

  return {
    clerkUserId,
    email: (primary ?? emailAddresses[0])?.emailAddress ?? "",
    name: [firstName, lastName].filter(Boolean).join(" ") || null,
    imageUrl: clerkUser.imageUrl ?? null,
    emailVerified: primary?.verification?.status === "verified",
  };
}

const NOT_VERIFIED_FOR_RELINK =
  "Email belongs to another user and is not verified for re-linking";
const VANISHED_AFTER_CONFLICT = "User row not found after insert conflict";

function failed(message: string): ProvisionResult {
  return { ok: false, message };
}

function existing(found: FindUserResult): ProvisionResult | null {
  switch (found.status) {
    case "found":
      return { ok: true, user: found.user, outcome: "already_existed" };
    case "error":
      return failed(found.message);
    case "missing":
      return null;
    default: {
      const _exhaustive: never = found;
      return _exhaustive;
    }
  }
}

async function sendWelcome({
  profile,
  sendWelcomeEmail,
}: {
  profile: UserProfile;
  sendWelcomeEmail: WelcomeEmailSender;
}) {
  try {
    await sendWelcomeEmail({ to: profile.email, name: profile.name });
  } catch (err) {
    logger.error(
      {
        error: err instanceof Error ? err.message : String(err),
        to: profile.email,
      },
      "Welcome email sender threw",
    );
  }
}

async function relinkByEmail({
  db,
  profile,
}: {
  db: UsersDb;
  profile: UserProfile;
}): Promise<ProvisionResult> {
  const { clerkUserId, email, name, imageUrl, emailVerified } = profile;
  if (!emailVerified || email === "") return failed(NOT_VERIFIED_FOR_RELINK);

  const relinked = await db.relink({
    email,
    clerkUserId,
    ...(name !== null && { name }),
    ...(imageUrl !== null && { imageUrl }),
  });
  return relinked.status === "relinked"
    ? { ok: true, user: relinked.user, outcome: "relinked" }
    : failed(relinked.message);
}

export function createUsers(openDb: () => UsersDb = supabaseUsersDb): Users {
  return {
    findUser(clerkUserId) {
      return openDb().findUser(clerkUserId);
    },

    async provisionUser({ profile, sendWelcomeEmail }) {
      const db = openDb();
      const { clerkUserId, email, name, imageUrl } = profile;

      const inserted = await db.insertIfAbsent({
        clerkUserId,
        email,
        name,
        imageUrl,
        paidCredits: SIGNUP_CREDITS,
      });

      switch (inserted.status) {
        case "created":
          await sendWelcome({ profile, sendWelcomeEmail });
          return { ok: true, user: inserted.user, outcome: "created" };
        case "clerk_id_taken":
          return (
            existing(await db.findUser(clerkUserId)) ??
            failed(VANISHED_AFTER_CONFLICT)
          );
        case "email_taken":
          return (
            existing(await db.findUser(clerkUserId)) ??
            relinkByEmail({ db, profile })
          );
        case "error":
          return failed(inserted.message);
        default: {
          const _exhaustive: never = inserted;
          return _exhaustive;
        }
      }
    },

    updateProfile(profile) {
      return openDb().updateProfile(profile);
    },

    deleteUser(clerkUserId) {
      return openDb().deleteUser(clerkUserId);
    },
  };
}
