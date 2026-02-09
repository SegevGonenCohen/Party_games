# Party Game — Noa and Seg's Housewarming

A mobile-first web app for a party guessing game. Each round, players receive a mystery fact about another guest and try to guess who it belongs to.

## Quick Start (Local Development)

```bash
# 1. Install dependencies and set up database
npm run setup

# 2. Copy environment config
cp .env.example .env
# Edit .env and set your ADMIN_PASSWORD

# 3. Start dev server (frontend + backend)
npm run dev
```

- **Game**: http://localhost:5173
- **Join page** (for QR code): http://localhost:5173/join
- **Admin login**: http://localhost:5173/admin

## How It Works

1. **Players join** by visiting the `/join` link (share via QR code). They enter their name and a fun/obscure fact about themselves.
2. **Admin starts the game** from the admin dashboard at `/admin`.
3. **Each round** (1 hour), every player is assigned a random fact from another player. They have 3 attempts to guess whose fact it is.
4. **Correct guess** = 1 point. The player with the most points wins!
5. **Admin can** start rounds early, pause, or end the game at any time.

## Tech Stack

- **Frontend**: React + TypeScript + Tailwind CSS v4 (via Vite)
- **Backend**: Express + Socket.IO (real-time updates)
- **Database**: SQLite via Prisma (zero setup; switch to PostgreSQL by changing one line)
- **Real-time**: Socket.IO for instant round/game updates

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | Database connection string | `file:./dev.db` (SQLite) |
| `ADMIN_PASSWORD` | Password for admin dashboard | `housewarming2025` |
| `PORT` | Server port | `3000` |
| `SESSION_SECRET` | Secret for cookie signing | (change this) |
| `BASE_URL` | Public URL of the app | `http://localhost:5173` |

## Production Deployment

### Option A: Render.com (Recommended — simplest)

1. Push this repo to GitHub.
2. Create a new **Web Service** on Render.
3. Set the build command: `npm run setup && npm run build`
4. Set the start command: `NODE_ENV=production npm start`
5. Add environment variables in Render dashboard:
   - `DATABASE_URL=file:./data/prod.db`
   - `ADMIN_PASSWORD=your-secure-password`
   - `SESSION_SECRET=some-random-string`
   - `PORT=3000`
6. Under "Disk", add a persistent disk mounted at `/data` to keep the SQLite database between deploys.

### Option B: Fly.io

```bash
flyctl launch
flyctl secrets set ADMIN_PASSWORD=your-password SESSION_SECRET=random-string
flyctl volumes create data --size 1
flyctl deploy
```

### Option C: Any VPS (DigitalOcean, etc.)

```bash
git clone <your-repo>
cd party-game
npm run setup
npm run build
NODE_ENV=production ADMIN_PASSWORD=secret PORT=3000 npm start
```

Use nginx or Caddy as a reverse proxy for HTTPS.

### Switching to PostgreSQL

1. Change `prisma/schema.prisma` provider from `"sqlite"` to `"postgresql"`
2. Set `DATABASE_URL` to your PostgreSQL connection string
3. Run `npx prisma db push`

## QR Code for the Party

Generate a QR code pointing to your deployed `/join` URL. You can use:
- https://www.qrcode-monkey.com
- `npx qrcode-terminal "https://your-domain.com/join"`
- Any QR code generator — just point it at `https://your-domain.com/join`

Print it out and place it at the party entrance!

## How to Operate at the Party — Admin Checklist

### Before the party
- [ ] Deploy the app (or run locally on a laptop connected to party WiFi)
- [ ] Set a strong `ADMIN_PASSWORD`
- [ ] Print a QR code pointing to `/join`
- [ ] Test the join flow on your phone

### As guests arrive
- [ ] Place the QR code at the entrance
- [ ] Encourage guests to join and enter a fun fact
- [ ] Watch the admin dashboard to see who has joined

### Starting the game
- [ ] Go to `/admin` and log in
- [ ] Make sure at least 2+ players have joined
- [ ] Hit **Start Game** — the first round begins immediately
- [ ] Announce to guests: "The first round has started! Check your phones!"

### During the party
- [ ] Use **Start Next Round Now** to trigger rounds early (don't have to wait the full hour)
- [ ] Use **Pause** if you need to make announcements or take a break
- [ ] Monitor the leaderboard on the admin dashboard
- [ ] Announce winners periodically to keep energy up

### Ending the game
- [ ] Type a final message (e.g., "Thanks for playing! The winner is...")
- [ ] Hit **End Game** — all players see the final message
- [ ] Announce the winner in person!

## Design Decisions

- **Late joiners** wait until the next round starts to get their assignment (ensures fairness).
- **Name matching** is case-insensitive and ignores extra whitespace.
- **SQLite** is used by default for zero-setup. It's perfectly fine for a party of ~50 people.
- **Assignments** use a derangement (circular permutation) to guarantee no one gets their own fact, with repeat-avoidance heuristics.
- **Real-time updates** use Socket.IO with a 15-second polling fallback for resilience.
- **Server-side enforcement** of all game rules (attempt limits, round timing, assignment stability).

## PWA Icons

For full PWA support, add `icon-192.png` and `icon-512.png` to the `public/` folder. Any square PNG will work — try an emoji or your party logo.
