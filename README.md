# Party Game

A fun guessing game for parties. Each round, every player gets a mystery fact about someone else at the party — and has to figure out who it belongs to. The person with the most correct guesses wins.

Works on any phone with a browser. No app download needed.

---

## How the game works

1. Guests scan a QR code (or visit a link) and enter their name + a fun fact about themselves.
2. The host starts the game from the admin dashboard.
3. Each round, every player sees a random fact from someone else and gets a few tries to guess whose it is.
4. Guess right = 1 point. Most points at the end wins!
5. The host controls everything: starting rounds, pausing, ending the game.

---

## Setup

### 1. Customize your party

Open `config.ts` in the project root. This is the only file you need to edit:

```ts
export const PARTY_NAME = "My Awesome Party!";             // shown in the header
export const PARTY_DATE = "2026-06-01";                    // for your reference
export const TOTAL_ROUNDS = 5;                             // game ends after this many rounds (0 = unlimited)
export const DEFAULT_ROUND_MINUTES = 60;                   // how long each round lasts
export const MAX_GUESS_ATTEMPTS = 3;                       // guesses per player per round
```

### 2. Install and run

You need [Node.js](https://nodejs.org/) (version 18 or higher). Then:

```bash
# Install everything and set up the database
npm run setup

# Copy the example environment file
cp .env.example .env
```

Open the `.env` file and change `ADMIN_PASSWORD` to something only you know. This is the password you'll use to control the game.

Then start the app:

```bash
npm run dev
```

This launches two things at once: the website (frontend) and the server (backend).

### 3. Open it in your browser

| Page | URL | Who it's for |
|---|---|---|
| Game | http://localhost:5173 | Players |
| Join | http://localhost:5173/join | Share this with guests (QR code) |
| Leaderboard | http://localhost:5173/leaderboard | Put this on a TV screen to see the leaderboard |
| Admin | http://localhost:5173/admin | Host only |

---

## Running the game at your party

### Before the party
- Deploy the app (see "Deploying" below) or run it on a laptop connected to the party WiFi.
- Set a strong admin password in `.env`.
- Generate a QR code that points to your `/join` URL. You can use any free QR code generator, e.g. [qrcode-monkey.com](https://www.qrcode-monkey.com). Print it out.
- Test the join flow on your phone to make sure it works.
- Add a picture labelled `celebration.png` in the folder `public`, this will be displayed when someone guesses correctly. 

### As guests arrive
- Place the QR code at the entrance or on tables.
- Tell guests to scan it, pick a display name, and enter a fun fact about themselves.
- You can watch who has joined on the admin dashboard.

### Starting the game
- Go to `/admin`, log in with your password.
- Once at least 2 people have joined, hit **Start Game**.
- Announce: "Check your phones — the first round just started!"

### During the game
- Each round runs on a timer. You can also hit **Start Next Round Now** if you don't want to wait.
- Use **Pause** if you need to interrupt (speeches, food, etc.).
- Keep the leaderboard page open on a TV to build excitement.

### Ending the game
- After the final round, the game ends automatically (if you set `TOTAL_ROUNDS` in `config.ts`).
- Or hit **End Game** manually at any time — you can type a custom final message.
- Announce the winner!

---

## Environment variables

These go in your `.env` file:

| Variable | What it does | Default |
|---|---|---|
| `ADMIN_PASSWORD` | Password to access the admin dashboard | `change-this-password` |
| `DATABASE_URL` | Where game data is stored | `file:./dev.db` (local file) |
| `PORT` | Port the server runs on | `3000` |
| `SESSION_SECRET` | Used to sign cookies (change to any random string) | `change-me-to-something-random` |
| `BASE_URL` | The public URL of your app | `http://localhost:5173` |

---

## Deploying (so guests can access it on their phones)

### Option A: Run locally on your WiFi

The simplest option. Run `npm run dev` on a laptop connected to your WiFi. Guests connect to the same WiFi and visit your laptop's local IP (e.g. `http://192.168.1.42:5173`). No internet needed.

To find your local IP: run `ipconfig getifaddr en0` (Mac) or `hostname -I` (Linux).

### Option B: Render.com (free tier, easiest cloud option)

1. Push this repo to GitHub.
2. Create a new **Web Service** on [Render](https://render.com).
3. Set the build command: `npm run setup && npm run build`
4. Set the start command: `NODE_ENV=production npm start`
5. Add your environment variables in the Render dashboard.
6. Under "Disk", add a persistent disk mounted at `/data` so the database survives deploys.

### Option C: Fly.io

```bash
flyctl launch
flyctl secrets set ADMIN_PASSWORD=your-password SESSION_SECRET=random-string
flyctl volumes create data --size 1
flyctl deploy
```

### Option D: Any server (DigitalOcean, AWS, your own machine)

```bash
git clone <your-repo>
cd party-game
npm run setup
npm run build
NODE_ENV=production ADMIN_PASSWORD=secret PORT=3000 npm start
```

Use a reverse proxy like [Caddy](https://caddyserver.com/) or nginx if you want HTTPS.

---

## Switching to PostgreSQL

By default, the app uses SQLite — a local file-based database. This is plenty for a party of up to ~50 people. If you need something heavier:

1. In `prisma/schema.prisma`, change the provider from `"sqlite"` to `"postgresql"`.
2. Set `DATABASE_URL` in `.env` to your PostgreSQL connection string.
3. Run `npx prisma db push`.

---

## Tech stack (for the curious)

- **Frontend**: React, TypeScript, Tailwind CSS, Vite
- **Backend**: Express, Socket.IO (for real-time updates)
- **Database**: SQLite via Prisma ORM
- **Real-time**: Socket.IO with a polling fallback

## Design notes

- **Late joiners** get their first assignment when the next round starts (so they don't miss context mid-round).
- **Name matching** is case-insensitive and ignores extra spaces, so "alice", "Alice", and "  alice  " all count.
- **Assignments** guarantee no one ever gets their own fact.
- All game rules (attempt limits, timing, etc.) are enforced on the server — you can't cheat by editing the page.
