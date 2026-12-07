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

## Important production security note

The current Vite configuration maps `GEMINI_API_KEY` to `process.env.API_KEY` at build time. Values injected this way can be included in the public browser bundle. Do not use a privileged or unrestricted production API key in this configuration. Before a public launch, move AI requests behind an authenticated server-side endpoint, keep provider credentials in server-side secrets, and enforce quotas and abuse protection there.

## Release-readiness

A baseline GitHub Actions workflow now runs TypeScript validation and a Vite production build on pull requests and pushes to the main branch. This is not a full production certification. Before launch, add end-to-end coverage for authentication and messaging, privacy and account-deletion flows, storage limits, accessibility checks, dependency/security review, and monitoring. The repository currently has no committed npm lockfile, so dependency versions are not yet fully reproducible in CI.
