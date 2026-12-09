# EventHub

EventHub is an event discovery and management app built with Next.js 15, TypeScript, Tailwind CSS, Supabase, and a local SQLite demo fallback.

## Run locally

Requirements: Node.js 22.5+ for the built-in `node:sqlite` module.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without Supabase variables the app uses a local database at `.eventhub-local/eventhub.db` and seeds demo events on first access.

Supabase mode requires `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`, plus every SQL file under `supabase/migrations` applied to the project. Password reset email also requires Supabase Auth email delivery and the `/api/auth/reset/confirm` callback URL allowed in Supabase Auth redirect settings. Keep any service role key private and server-only; the app's user-facing routes use the SSR user client. `EVENTHUB_SESSION_SECRET` is optional for local sessions; set a long random value if local mode needs a stable secret across deployments.

## Checks

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Local demo accounts

- Attendee: `attendee@eventhub.demo`
- Organizer: `organizer@eventhub.demo`
- Admin: `admin@eventhub.demo`
- Password for each: `DemoPass123!`

Use the landing page to discover events, sign in, reserve a ticket, and manage it in the attendee dashboard. Sign in as organizer to create a draft or published event, upload a cover, change inventory, and see attendees and analytics. Sign in as admin to moderate event status, update account roles, and manage categories.

SQLite demo state is stored in `.eventhub-local/eventhub.db`; delete that local directory manually when you want a fresh seeded demo. Uploaded local images are stored in `public/uploads/`.
