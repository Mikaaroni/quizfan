# QuizFun

A private real-time multiplayer quiz platform for friends, university events, and gatherings.

---

## Main Features

- **Host-Authoritative Real-Time Engine**: Server-synced countdown timers (pause, resume, `+5/+10/+15s`, `-5s`, custom duration, disable), live answer distributions, and instant leaderboard updates via Socket.IO.
- **4 Game Modes**: Classic, Team, Practice, and Host-Controlled sessions with 15+ configurable rules (speed scoring, randomized questions/options, late join, host approval queue, audio controls).
- **6 Question Types**: Multiple Choice (Single), Multiple Select, True/False, Short Answer (with host override), Image-based, and Video-based questions.
- **Full Light, Dark & System Themes**: Centralized CSS variable design tokens with zero-flash initialization, `localStorage` persistence, and live OS theme sync.
- **Mobile & PWA Ready**: Responsive across smartphones (iOS & Android), tablets, laptops, and TVs with mobile navigation drawer, tabbed host controls, touch-friendly drag-and-drop question reordering, iOS safe-area support, and Add to Home Screen manifest.
- **Moderation & Admin**: Participant approval queue, mute/disqualify/remove/block controls, score adjustments, and an Admin Dashboard for user and quiz moderation.

---

## Technology Stack

- **Monorepo**: npm workspaces (`shared`, `server`, `client`)
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React, `@dnd-kit`, Socket.IO Client
- **Backend**: Node.js, Express, Socket.IO, Firebase Admin SDK (Cloud Firestore), JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `zod`
- **Testing**: Vitest & Supertest

---

## Installation & Local Development

### Prerequisites

- Node.js 20+ and npm 10+

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy the example environment files and fill in your values:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

See [Environment Variables](#environment-variables) below for details.

### 3. Build Shared Types & Seed Firestore (Optional)

```bash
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

- **Frontend (Vite)**: `http://localhost:5173` (proxies `/api`, `/uploads`, and `/socket.io` to port `4000`)
- **Backend (Express + Socket.IO)**: `http://localhost:4000`

---

## Environment Variables

### Server (`server/.env`)

| Variable | Description | Example |
|---|---|---|
| `FIREBASE_PROJECT_ID` | Firebase Project ID (for Cloud Firestore) | `quizfan-12345` |
| `FIREBASE_CLIENT_EMAIL` | Firebase Service Account client email | `firebase-adminsdk-...@...iam.gserviceaccount.com` |
| `FIREBASE_PRIVATE_KEY` | Firebase Service Account private key | `"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"` |
| `JWT_SECRET` | Secret key for signing JWT auth tokens | `your-long-random-secret` |
| `PORT` | Port for Express + Socket.IO server | `4000` |
| `CLIENT_ORIGIN` | Allowed frontend origin(s) for CORS (comma-separated) | `http://localhost:5173` |

### Client (`client/.env`)

| Variable | Description | Example |
|---|---|---|
| `VITE_API_URL` | Backend base URL in production (leave empty in dev to use Vite proxy) | `https://quizfan-api.onrender.com` |

---

## Build & Test Commands

```bash
# Typecheck all workspaces
npm run typecheck

# Build all workspaces (shared -> server -> client)
npm run build

# Run server API & real-time Socket.IO tests
npm test
```

---

## Deployment Architecture

Because **QuizFun** uses a persistent **Express + Socket.IO** server for real-time multiplayer state, timers, and WebSockets, Vercel's serverless functions cannot reliably host the stateful Socket.IO backend.

Instead, QuizFun uses a split deployment architecture:

1. **Frontend on Vercel** (`vercel.json`):
   - Framework Preset: `Vite`
   - Build Command: `npm run build --workspace=shared && npm run build --workspace=client`
   - Output Directory: `client/dist`
   - Environment Variable: `VITE_API_URL=https://<your-backend-url>`
   - SPA rewrites route all paths to `/index.html`.
2. **Backend on Render (or Railway / Fly.io)** (`render.yaml`):
   - Persistent Node.js web service running Express + Socket.IO + Cloud Firestore.
   - Build Command: `npm install --include=dev && npm run build --workspace=shared && npm run build --workspace=server`
   - Start Command: `npm run start --workspace=server`
   - Health Check: `/api/health`
   - Environment Variables: `JWT_SECRET`, `CLIENT_ORIGIN=https://<your-vercel-domain>`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.

---

## Links

- **GitHub Repository**: `https://github.com/<your-username>/quizfan` *(pending push)*
- **Production Frontend (Vercel)**: `https://quizfan.vercel.app` *(pending deployment)*
- **Production Backend (Render)**: `https://<your-backend-url>` *(pending deployment)*
