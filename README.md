# QuizFun

A private real-time multiplayer quiz platform for friends, university events, and gatherings—built for **100% serverless deployment on Vercel + Supabase**.

---

## Main Features

- **Host-Authoritative Real-Time Engine**: Server-synced countdown timers (pause, resume, `+5/+10/+15s`, `-5s`, custom duration, disable), live answer distributions, presence indicators, and instant leaderboard updates powered by **Supabase Realtime (Broadcast + Presence)** and **PostgreSQL**.
- **4 Game Modes**: Classic, Team (with lobby team switching & host team reassignment), Practice, and Host-Controlled sessions with 15+ configurable rules (speed scoring, randomized questions/options, late join, host approval queue, leaderboard between questions, audio controls).
- **6 Question Types**: Multiple Choice (Single), Multiple Select, True/False, Short Answer (with host override), Image-based, and Video-based questions with permanent **Supabase Storage** uploads.
- **Full Light, Dark & System Themes**: Centralized CSS variable design tokens with zero-flash initialization, `localStorage` persistence, and live OS theme sync.
- **Mobile & PWA Ready**: Responsive across smartphones, tablets, laptops, and TVs with mobile navigation drawer, tabbed host controls, touch-friendly drag-and-drop question reordering, iOS safe-area support, and Add to Home Screen manifest.
- **Moderation & Admin**: Participant approval queue, mute/disqualify/remove/block controls, score adjustments, and an Admin Dashboard with immediate JWT revocation for disabled accounts.

---

## Technology Stack

- **Monorepo**: npm workspaces (`shared`, `server`, `client`) + Vercel Serverless entry (`api/index.mjs`)
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React, `@dnd-kit`, `@supabase/supabase-js`
- **Backend**: Express (running on Vercel Serverless Functions in production), `@supabase/supabase-js` (PostgreSQL, Storage, Realtime Broadcast API), JWT (`jsonwebtoken`), `bcryptjs`, `multer` (memory + magic-byte validation), `zod`
- **Database & Infra**: Supabase (PostgreSQL 17, Storage `quiz-media` bucket, Realtime) + Vercel
- **Testing**: Vitest & Supertest

---

## Installation & Local Development

### Prerequisites

- Node.js 20+ and npm 10+
- Supabase CLI (`supabase`) and Vercel CLI (`vercel`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy the example environment files and fill in your Supabase credentials:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### 3. Push Database Migrations & Seed Supabase

```bash
supabase db push --remote
npm run build --workspace=shared
npm run db:seed
```

The seed script creates two demo accounts for local testing:
- **Host**: `host@quizpulse.dev` / `host123`
- **Admin**: `admin@quizpulse.dev` / `admin123`

### 4. Start Development Servers

```bash
npm run dev
```

- **Frontend (Vite)**: `http://localhost:5173` (proxies `/api` to port `4000`)
- **Backend (Express)**: `http://localhost:4000`

---

## Environment Variables (Vercel)

Set these in Vercel (Project Settings → Environment Variables, or via `vercel env add`):

| Variable | Scope | Description |
|---|---|---|
| `SUPABASE_URL` | Server | Supabase project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Supabase service role key (used by `/api/*` only) |
| `JWT_SECRET` | Server | Long random secret (min 16 chars) for signing auth/participant JWTs |
| `VITE_SUPABASE_URL` | Client | Supabase project URL for browser Realtime |
| `VITE_SUPABASE_ANON_KEY` | Client | Supabase public anon key for browser Realtime |

---

## Build & Test Commands

```bash
# Typecheck all workspaces
npm run typecheck

# Build all workspaces (shared -> server -> client)
npm run build

# Run server API & game engine tests
npm test
```

---

## Deployment (Vercel Only)

Everything deploys as a single Vercel project ([vercel.json](file:///C:/Users/ASUS/Documents/External%20Project/quizfan/vercel.json)):
- **Static Frontend**: Built to `client/dist` via Vite.
- **Serverless Backend API**: `/api/*` rewrites to [api/index.mjs](file:///C:/Users/ASUS/Documents/External%20Project/quizfan/api/index.mjs), which runs the Express app backed by Supabase Postgres, Storage, and Realtime.
