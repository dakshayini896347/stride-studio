# DEPLOYMENT.md — STRIDE STUDIO

**Last Updated:** 2026-12-05
**Status:** Supabase Database Schemas Executed (Phases 1–3A); Edge Function Implemented Locally (Awaiting Owner Deployment)

## 1. Current Environment Findings
- Frontend application builds cleanly via Vite (`npm run build` → `dist/`).
- Database scripts executed in Supabase: `database_setup.sql`, `phase2_storefront_migration.sql`, `phase3_staff_management_migration.sql`.
- Supabase Edge Function implemented at `supabase/functions/manage-staff-account/index.ts` (not yet deployed; `supabase` / `deno` CLIs are not installed locally).

## 2. Frontend vs Server Environment Secrets (Strict Separation)

### Browser / Vite (`C:\project\.env` — template in `.env.example`)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (or fallback `VITE_SUPABASE_ANON_KEY`)
- **NEVER place `SUPABASE_SERVICE_ROLE_KEY` in `.env` or any `VITE_*` variable.**

### Supabase Edge Function Secrets (`manage-staff-account`)
Configure these exclusively in **Supabase Dashboard → Edge Functions → Secrets** (or `supabase secrets set`):
- `SUPABASE_URL`: Your Supabase project URL.
- `SUPABASE_ANON_KEY`: Your Supabase anon/publishable key (used solely by `callerClient.auth.getUser(token)` and `resetPasswordForEmail`).
- `SUPABASE_SERVICE_ROLE_KEY`: Your Supabase service-role secret key (used exclusively inside the Edge Function server).
- Optional URL/CORS restrictions:
  - `SITE_URL`: Production storefront/portal origin (used to restrict `redirect_to`).
  - `ALLOWED_ORIGINS`: Comma-separated list of allowed browser origins (e.g., `https://your-domain.com,http://localhost:5173`).

## 3. Deploying `manage-staff-account` Edge Function
- **Option A — Supabase Dashboard:** Copy [`supabase/functions/manage-staff-account/index.ts`](../supabase/functions/manage-staff-account/index.ts), create Edge Function named `manage-staff-account`, configure the secrets above, and deploy. Note: the function performs full cryptographic JWT verification internally via `auth.getUser(token)` + `public.profiles` active-Admin check (if using newer ECC/publishable JWT settings where Supabase Gateway `verify_jwt` mismatches occur, disable Gateway JWT verification and let the function verify tokens directly).
- **Option B — Supabase CLI (when installed):**
  1. `supabase login`
  2. `supabase link --project-ref <your-project-ref>`
  3. `supabase secrets set SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=...`
  4. `supabase functions deploy manage-staff-account`

## 4. Backup & Rollback Policy
- Never commit `.env` or server secrets to Git or `.ai/`.
- Pre-Phase 3A backup created locally (`stride_studio_before_phase3a.backup`).
- Remember PostgreSQL enum values (`manager`, `inventory_staff`, `order_staff`) added to `public.user_role` cannot be dropped in place without recreating the enum type; reassign rows to `'customer'`/`'admin'` before reverting code.
