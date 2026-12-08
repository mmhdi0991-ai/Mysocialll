# My Social

My Social is a React 19 + TypeScript social application built with Vite. The repository includes Supabase client integration, authentication and settings screens, media handling, and a Progressive Web App manifest/service worker.

## Tech stack

- React 19 and TypeScript
- Vite 6
- Supabase JavaScript client
- Framer Motion
- Lucide icons
- Google GenAI SDK

## Run locally

Requirements: a current Node.js LTS release and npm.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local `.env.local` file and configure the Google AI credential expected by the Vite configuration:

   ```dotenv
   GEMINI_API_KEY=your_development_key
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Create a production build:

   ```bash
   npm run build
   ```

5. Preview the production build:

   ```bash
   npm run preview
   ```

## Supabase setup

The Supabase project URL and publishable client key are configured in `supabaseClient.ts`. These are browser-side configuration values, not service-role secrets.

Before accepting real users, verify that Row Level Security is enabled for every exposed table and storage bucket, that policies enforce per-user access, and that no service-role key is shipped to the browser. Review the SQL migrations and storage policies in `supabase/` before production deployment.

## AI caption endpoint setup

AI caption generation now calls the Supabase Edge Function `generate-caption`; the Google AI credential is no longer injected by Vite into the browser bundle.

Before enabling this feature in a deployed environment:

1. Apply the migration in `supabase/migrations/202612070001_ai_caption_quota.sql`.
2. Deploy the function with `supabase functions deploy generate-caption`.
3. Set the server-side secret with `supabase secrets set GEMINI_API_KEY=YOUR_KEY`.
4. Keep the Gemini key out of frontend environment variables, Git commits, and client-side build settings.

The Edge Function verifies the user's Supabase session and enforces a per-account daily quota of 20 caption requests. The quota table is not directly accessible to client roles. The function and migration are committed but have not been deployed or applied to the live Supabase project from this repository connection.

## Release-readiness

GitHub Actions runs TypeScript validation and a Vite production build. CodeQL security analysis and Dependabot update monitoring are configured. These checks are not a full production certification. Before launch, add end-to-end coverage for authentication and messaging, privacy and account-deletion flows, storage limits, accessibility checks, dependency/security review, and monitoring. The repository currently has no committed npm lockfile, so dependency versions are not yet fully reproducible in CI.
