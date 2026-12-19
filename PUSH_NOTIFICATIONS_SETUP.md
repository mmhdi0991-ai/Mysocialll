# My Social Web Push setup

The app-side subscription UI and service-worker display handler are included in this change. Actual delivery requires a VAPID key pair and a Supabase Database Webhook; no credentials are committed.

## 1. Apply the migration
Run `supabase/migrations/20261219000000_push_subscriptions.sql` in the Supabase SQL editor. It creates a per-user subscription table protected by RLS. This migration is additive and does not modify existing rows.

## 2. Configure keys
Generate a VAPID key pair in a trusted environment (for example, with `npx web-push generate-vapid-keys`). Add these secrets to the Supabase Edge Function environment:

- `VAPID_PUBLIC_KEY` — public key (also provide it to the frontend build as `VITE_WEB_PUSH_PUBLIC_KEY`).
- `VAPID_PRIVATE_KEY` — private key; never put it in the frontend or Git repository.
- `VAPID_SUBJECT` — a mailto contact, for example `mailto:admin@example.com`.
- `PUSH_WEBHOOK_SECRET` — a long random secret shared only with the Database Webhook.
- `APP_URL` — the canonical My Social app URL.

The Supabase platform supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to deployed Edge Functions.

## 3. Deploy and connect the sender
Deploy the `send-push` Edge Function. Create a Supabase Database Webhook on `public.notifications`, event `INSERT`, POSTing to `https://<project-ref>.supabase.co/functions/v1/send-push`. Add header `x-push-webhook-secret: <same PUSH_WEBHOOK_SECRET>` and JSON content type. The function validates this shared secret before using the service-role key.

## 4. Build and enable on a device
Build the frontend with `VITE_WEB_PUSH_PUBLIC_KEY` set. Install My Social as a PWA on Android/Chrome (or a supported browser), sign in, then open Settings → Notifications → Enable on this device and allow the browser permission prompt.

## Current event coverage
This sender handles notification rows already written to `public.notifications` (currently likes and follow activity). Direct-message delivery requires a separate server-side message event integration and is not claimed by this first pass. Browser permission, VAPID configuration, migration, Edge Function deployment, and Database Webhook setup are all required before real lock-screen alerts can be delivered.
