# QUIZFAN - Quiz System by irfan

A real-time multiplayer quiz system built for **100% serverless deployment on Vercel + Supabase**, adapted across wide desktop monitors, laptops, iPads/tablets, and mobile phones.

---

## Core Capabilities

- **Authoritative Real-Time Engine**: Server-synced countdown timers (pause, resume, `+5/+10/+15s`, `-5s`, custom duration, disable), live answer distributions, online presence, and standings powered by **Supabase Realtime (Broadcast + Presence)** and **PostgreSQL**.
- **4 Session Modes**: Classic, Team (lobby team switcher & host reassignment), Practice, and Host-Controlled sessions with grouped gameplay, access, and audio rules.
- **6 Question Formats**: Multiple Choice (Single), Multiple Select, True/False, Short Answer (with host override), Image, and Video questions backed by **Supabase Storage**.
- **Hardened Account Security**: 10+ character strong password policy with live strength meter, `bcryptjs` cost-12 hashing, constant-time login protection, 5-attempt 15-minute brute-force lockout, bot honeypot, optional private `HOST_INVITE_CODE` registration gate, `token_version` session revocation (password change + Sign Out All Devices), and strict HTTP security headers.
- **Adaptive Multi-Device UI**: Engineered for PCs/projectors, laptops, iPads/tablets (portrait & landscape), and smartphones with Light/Dark/System themes, crisp vector SVG icon badges (zero emojis), and PWA offline fallback.

---

## Technology Stack

- **Monorepo**: npm workspaces (`shared`, `server`, `client`) + Vercel Serverless entry (`api/index.mjs`)
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Lucide React, `@dnd-kit`, `@supabase/supabase-js`
- **Backend**: Express on Vercel Serverless Functions, `@supabase/supabase-js` (PostgreSQL, Storage, Realtime Broadcast API), JWT, `bcryptjs`, `multer` (memory + magic-byte inspection), `zod`
- **Infrastructure**: Supabase + Vercel
- **Testing**: Vitest & Supertest

---

## Local Development

```bash
npm install
supabase db push --remote
npm run build --workspace=shared
npm run db:seed
npm run dev
```

- Frontend (Vite): `http://localhost:5173` (proxies `/api` to port `4000`)
- Backend (Express): `http://localhost:4000`

---

## Environment Variables (Vercel)

| Variable | Scope | Description |
|---|---|---|
| `SUPABASE_URL` | Server | Supabase project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Supabase service role key (server-only) |
| `JWT_SECRET` | Server | Random secret (min 16 chars) for signing auth/participant JWTs |
| `HOST_INVITE_CODE` | Server (Optional) | Set to require an invite code for new Host account creation |
| `VITE_SUPABASE_URL` | Client | Supabase project URL for browser Realtime |
| `VITE_SUPABASE_ANON_KEY` | Client | Supabase anon key for browser Realtime |

---

## Verification Commands

```bash
npm run typecheck
npm run build
npm test
```
