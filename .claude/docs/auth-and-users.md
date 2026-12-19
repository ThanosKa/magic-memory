# Auth and users

## Route protection

- `proxy.ts` protects the `/restore` and `/profile` pages. It lets everything through when the Clerk env vars are missing or Clerk fails to load, so it is never the check an API route relies on.
- `proxy.ts` runs only on `/restore`, `/profile` and `/api/*` (its `config.matcher`). Every other page is prerendered at build time and served from the static cache (`x-vinext-cache: HIT`), so marketing pages run no server code and read the session in the browser. Clerk's middleware on a page makes vinext render it on every request.
- A new protected page goes in both the `createRouteMatcher` list and `config.matcher` in `proxy.ts`, and the matcher test in `__tests__/proxy.test.ts`. A page that calls server `auth()` needs the matcher too.

## Two user ids

- `auth()` returns the Clerk id, stored in `users.clerk_user_id`. Foreign keys and SQL functions use `users.id` (UUID). Each has its branded type, `ClerkUserId` and `UserId`, defined with their guards in `lib/users/ids.ts` and imported from `lib/users` (ADR-0002).
- `lib/users` is the only path from a Clerk id to a User: `createUsers()` gives `findUser`, `provisionUser`, `updateProfile` and `deleteUser`. `GET /api/credits`, the Clerk webhook and `create-checkout` call it, and the credit ledger's `findUser` is the same lookup. `findUser` answers `found`, `missing` or `error`, never `missing` on a failed read.
- Its database seam is `UsersDb` in `lib/users/users-db.ts` (Supabase adapter `supabaseUsersDb`), with a PGlite adapter in `__tests__/lib/users/pglite-users-db.ts`, so the Provisioning and Re-link rules are tested on the real SQL (`__tests__/lib/users/users.test.ts`) and the route tests mock only Clerk, svix, Resend and Stripe.

## Creating the `users` row

- One mapping, `profileFromClerk` in `lib/users/index.ts`, turns a Clerk user (the SDK's in `GET /api/credits`, the webhook payload's in `user.created` and `user.updated`) into the profile Provisioning and the profile update use: the primary address, else the first; verified only when the primary is verified; first and last name joined.
- `user.created` in `app/api/clerk/webhook/route.ts` calls `provisionUser` too, so both entry points follow one Provisioning rule. `provisionUser` itself sends the welcome email, on "created" only and awaited before it returns, so a new User gets exactly one whichever path wins the race (the webhook and `GET /api/credits` pass it `sendWelcomeEmail` from `lib/email.ts`, and neither sends it again); a failed send is logged and never fails Provisioning. "created" is the only outcome that sends; "already_existed" (a retried webhook, or the fallback got there first) answers 200 and writes nothing; "relinked" answers 200 and logs it; a failure answers 500 so Clerk retries.
- `GET /api/credits` reads the row with `findUser` and calls `provisionUser` when it answers `missing`, which sends the new User's welcome email. This closes the race where a new signup loads the app before the webhook lands and sees 0 credits. An `error` answer is not `missing`: the route answers 500 and never calls Clerk or `provisionUser`.
- When the email already exists under another Clerk id (user recreated, or a dev-to-prod instance switch), `provisionUser` re-links the row to the new id at once, from whichever entry point comes first, keeping its credits and history. A row is re-linked only when the email is the Clerk user's primary address, Clerk reports it verified and it is not empty; otherwise `provisionUser` fails (the webhook answers 500, `GET /api/credits` answers 500) and writes nothing. The re-link also sets the name and image when Clerk sent them, and keeps the stored ones when not. This is safe because other tables reference `users.id`.
- Known and accepted risk (owner decision): the re-link matches on email alone and does not check that the old Clerk id is gone. If Clerk user A changes email and A's `user.updated` is late or lost, a new Clerk user B who verifies A's old address could take A's row. The same email-only match also hands a deleted account's row and history to a new signup with that email if the deleted account's `user.deleted` webhook has not landed yet. Closing it needs a Clerk `users.getUser(oldClerkId)` not-found check.
- Keep the `provisionUser` insert away from existing rows: it must never change the balance of a user who already has a row. It inserts or does nothing on a `clerk_user_id` conflict (`ignoreDuplicates`), then returns the existing row untouched (ADR-0001).
- Two Provisionings for one new User at once (the webhook and `GET /api/credits`) can make the loser's insert hit the unique email index of the row the winner has just inserted, not the `clerk_user_id` conflict. So on an email conflict `provisionUser` first reads the row by Clerk id: when it exists the answer is `already_existed`, with no write and no email; only when it does not do the Re-link rules apply. `pnpm test:db -t race` proves one `created` and one `already_existed` on the local stack.

## Clerk webhook

- Verify with `svix` on the raw `request.text()` body, then parse the event with the Zod schema in the route.
- Answer 500 on a database failure so Clerk retries.
- `user.updated` writes the email (by the same primary-address rule as `user.created`), name and image to the row with that Clerk id, through `updateProfile`.
- `user.deleted` deletes the row through `deleteUser`; `ON DELETE CASCADE` removes restorations and purchases.
- An event whose `data.id` is not a Clerk id (`user_…`) fails the Zod parse and answers 400.

## Clerk styling

Clerk's appearance is built from the theme tokens in `lib/theme/clerk-appearance.ts`.
