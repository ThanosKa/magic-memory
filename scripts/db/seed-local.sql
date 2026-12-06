-- Local data only (pnpm db:reset). Fixed ids so tests and notes can name each row.

INSERT INTO users (id, clerk_user_id, email, name, paid_credits, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000000', 'user_seed_balance_0', 'balance-0@example.test', 'Balance Zero', 0, now() - interval '30 days', now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000000001', 'user_seed_balance_1', 'balance-1@example.test', 'Balance One', 1, now() - interval '2 days', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000002', 'user_seed_balance_many', 'balance-many@example.test', 'Balance Many', 195, now() - interval '60 days', now() - interval '3 days'),
  -- Re-linked: the row predates its current Clerk id and keeps its Credits and history.
  ('00000000-0000-4000-8000-000000000003', 'user_seed_relinked_new', 'relinked@example.test', 'Re-linked', 17, now() - interval '90 days', now() - interval '5 days');

INSERT INTO purchases (user_id, stripe_payment_id, credits_purchased, amount_paid, package_type, created_at) VALUES
  ('00000000-0000-4000-8000-000000000002', 'pi_seed_starter', 20, 999, 'starter', now() - interval '50 days'),
  ('00000000-0000-4000-8000-000000000002', 'pi_seed_growth', 60, 1999, 'growth', now() - interval '40 days'),
  ('00000000-0000-4000-8000-000000000002', 'pi_seed_premium', 120, 2999, 'premium', now() - interval '20 days'),
  ('00000000-0000-4000-8000-000000000003', 'pi_seed_relinked_starter', 20, 999, 'starter', now() - interval '80 days');

INSERT INTO restorations (user_id, original_image_url, restored_image_url, created_at) VALUES
  ('00000000-0000-4000-8000-000000000000', 'ephemeral:wedding.jpg', 'https://replicate.delivery/seed/wedding.png', now() - interval '29 days'),
  ('00000000-0000-4000-8000-000000000002', 'ephemeral:grandma.jpg', 'https://replicate.delivery/seed/grandma.png', now() - interval '10 days'),
  ('00000000-0000-4000-8000-000000000002', 'ephemeral:school.png', 'https://replicate.delivery/seed/school.png', now() - interval '9 days'),
  ('00000000-0000-4000-8000-000000000003', 'ephemeral:old-house.webp', 'https://replicate.delivery/seed/old-house.png', now() - interval '85 days');
