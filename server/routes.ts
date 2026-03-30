import type { Express } from "express";
import type { Server } from "socket.io";
import { prisma } from "./db.js";
import { gameScheduler } from "./index.js";
import { nanoid } from "nanoid";
import { createAssignments } from "./game.js";
import { MAX_GUESS_ATTEMPTS, PARTY_NAME } from "../config.js";

// Middleware to authenticate player by token
async function authenticatePlayer(req: any, res: any, next: any) {
  const token = req.headers["x-player-token"] as string;
  if (!token) {
    return res.status(401).json({ error: "No player token provided" });
  }
  const player = await prisma.player.findUnique({ where: { token } });
  if (!player) {
    return res.status(401).json({ error: "Invalid player token" });
  }
  // Update last active
  await prisma.player.update({
    where: { id: player.id },
    data: { lastActiveAt: new Date() },
  });
  req.player = player;
  next();
}

// Middleware to authenticate admin
function authenticateAdmin(req: any, res: any, next: any) {
  const adminPassword = req.headers["x-admin-password"] as string;
  if (!adminPassword || adminPassword !== process.env.ADMIN_PASSWORD) {
    return res.status(403).json({ error: "Invalid admin password" });
  }
  next();
}

export function setupRoutes(app: Express, io: Server) {
  // ── Manifest (generated from config) ──

  app.get("/manifest.json", (_req, res) => {
    res.json({
      name: PARTY_NAME,
      short_name: "Party Game",
      description: "Guess who's behind the mystery facts!",
      start_url: "/join",
      display: "standalone",
      background_color: "#0f172a",
      theme_color: "#0d9488",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    });
  });

  // ── Player Routes ──

  // Join the game
  app.post("/api/join", async (req, res) => {
    try {
      const { name, fact } = req.body;

      if (!name || typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({ error: "Display name is required" });
      }
      if (name.trim().length > 50) {
        return res.status(400).json({ error: "Display name must be 50 characters or fewer" });
      }
      if (!fact || typeof fact !== "string" || fact.trim().length === 0) {
        return res.status(400).json({ error: "A fun fact is required" });
      }
      if (fact.trim().length > 500) {
        return res.status(400).json({ error: "Fun fact must be 500 characters or fewer" });
      }

      const token = nanoid(32);
      const player = await prisma.player.create({
        data: {
          name: name.trim(),
          fact: fact.trim(),
          token,
        },
      });

      io.emit("player-joined", { playerCount: await prisma.player.count() });

      return res.json({
        id: player.id,
        name: player.name,
        fact: player.fact,
        token: player.token,
      });
    } catch (err) {
      console.error("Join error:", err);
      return res.status(500).json({ error: "Failed to join" });
    }
  });

  // Get player info by token
  app.get("/api/me", authenticatePlayer, async (req: any, res) => {
    const player = req.player;
    return res.json({
      id: player.id,
      name: player.name,
      fact: player.fact,
    });
  });

  // Update player info
  app.put("/api/me", authenticatePlayer, async (req: any, res) => {
    try {
      const { name, fact } = req.body;

      if (!name || typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({ error: "Display name is required" });
      }
      if (name.trim().length > 50) {
        return res.status(400).json({ error: "Display name must be 50 characters or fewer" });
      }
      if (!fact || typeof fact !== "string" || fact.trim().length === 0) {
        return res.status(400).json({ error: "A fun fact is required" });
      }
      if (fact.trim().length > 500) {
        return res.status(400).json({ error: "Fun fact must be 500 characters or fewer" });
      }

      const updated = await prisma.player.update({
        where: { id: req.player.id },
        data: { name: name.trim(), fact: fact.trim() },
      });

      return res.json({
        id: updated.id,
        name: updated.name,
        fact: updated.fact,
      });
    } catch (err) {
      console.error("Update error:", err);
      return res.status(500).json({ error: "Failed to update" });
    }
  });

  // Get game state for player
  app.get("/api/game-state", authenticatePlayer, async (req: any, res) => {
    try {
      const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });
      const activeRound = await prisma.round.findFirst({
        where: { status: "active" },
        orderBy: { roundNumber: "desc" },
      });

      let assignment = null;
      let attempts: any[] = [];
      let attemptsUsed = 0;

      if (activeRound) {
        assignment = await prisma.assignment.findUnique({
          where: {
            roundId_guesserPlayerId: {
              roundId: activeRound.id,
              guesserPlayerId: req.player.id,
            },
          },
          include: { target: { select: { fact: true } } },
        });

        if (assignment) {
          attempts = await prisma.guessAttempt.findMany({
            where: {
              roundId: activeRound.id,
              guesserPlayerId: req.player.id,
            },
            orderBy: { createdAt: "asc" },
          });
          attemptsUsed = attempts.length;
        }
      }

      // Calculate score: total correct guesses across all rounds
      const score = await prisma.guessAttempt.count({
        where: {
          guesserPlayerId: req.player.id,
          isCorrect: true,
        },
      });

      const lastCompletedRound = await prisma.round.findFirst({
        where: { status: "completed" },
        orderBy: { roundNumber: "desc" },
        include: {
          assignments: {
            where: { guesserPlayerId: req.player.id },
            include: { target: { select: { name: true, fact: true } } },
          },
        },
      });

      let lastRoundResult = null;
      if (lastCompletedRound && lastCompletedRound.assignments.length > 0) {
        const lastAssignment = lastCompletedRound.assignments[0];
        const wasCorrect = await prisma.guessAttempt.findFirst({
          where: {
            roundId: lastCompletedRound.id,
            guesserPlayerId: req.player.id,
            isCorrect: true,
          },
        });
        lastRoundResult = {
          roundNumber: lastCompletedRound.roundNumber,
          targetName: lastAssignment.target.name,
          targetFact: lastAssignment.target.fact,
          guessedCorrectly: !!wasCorrect,
        };
      }

      return res.json({
        gameStatus: gameState?.status || "waiting",
        gameMessage: gameState?.message || "",
        round: activeRound
          ? {
              id: activeRound.id,
              roundNumber: activeRound.roundNumber,
              startTime: activeRound.startTime.toISOString(),
              endTime: activeRound.endTime.toISOString(),
            }
          : null,
        assignment: assignment
          ? {
              fact: assignment.target.fact,
              attemptsUsed,
              maxAttempts: MAX_GUESS_ATTEMPTS,
              solved: attempts.some((a) => a.isCorrect),
              guesses: attempts.map((a) => ({
                text: a.guessText,
                isCorrect: a.isCorrect,
              })),
            }
          : null,
        score,
        lastRoundResult,
      });
    } catch (err) {
      console.error("Game state error:", err);
      return res.status(500).json({ error: "Failed to get game state" });
    }
  });

  // Submit a guess
  app.post("/api/guess", authenticatePlayer, async (req: any, res) => {
    try {
      const { guess } = req.body;

      if (!guess || typeof guess !== "string" || guess.trim().length === 0) {
        return res.status(400).json({ error: "Guess cannot be empty" });
      }
      if (guess.trim().length > 100) {
        return res.status(400).json({ error: "Guess is too long" });
      }

      const activeRound = await prisma.round.findFirst({
        where: { status: "active" },
        orderBy: { roundNumber: "desc" },
      });

      if (!activeRound) {
        return res.status(400).json({ error: "No active round" });
      }

      // Check round hasn't expired
      if (new Date() > activeRound.endTime) {
        return res.status(400).json({ error: "Round has ended" });
      }

      const assignment = await prisma.assignment.findUnique({
        where: {
          roundId_guesserPlayerId: {
            roundId: activeRound.id,
            guesserPlayerId: req.player.id,
          },
        },
        include: { target: true },
      });

      if (!assignment) {
        return res.status(400).json({ error: "You have no assignment this round" });
      }

      // Check attempt count
      const existingAttempts = await prisma.guessAttempt.findMany({
        where: {
          roundId: activeRound.id,
          guesserPlayerId: req.player.id,
        },
        orderBy: { createdAt: "desc" },
      });

      if (existingAttempts.length >= MAX_GUESS_ATTEMPTS) {
        return res.status(400).json({ error: "No attempts remaining this round" });
      }

      // Reject rapid duplicate submissions
      const lastAttempt = existingAttempts[0];
      if (lastAttempt && lastAttempt.guessText === guess.trim()) {
        return res.status(400).json({ error: "Duplicate guess" });
      }

      // Check if already solved
      if (existingAttempts.some((a) => a.isCorrect)) {
        return res.status(400).json({ error: "You already guessed correctly this round" });
      }

      // Check if guess is correct (case-insensitive, trimmed)
      const normalizedGuess = guess.trim().toLowerCase().replace(/\s+/g, " ");
      const normalizedTarget = assignment.target.name.trim().toLowerCase().replace(/\s+/g, " ");
      const isCorrect = normalizedGuess === normalizedTarget;

      const attempt = await prisma.guessAttempt.create({
        data: {
          roundId: activeRound.id,
          guesserPlayerId: req.player.id,
          guessText: guess.trim(),
          isCorrect,
        },
      });

      // Emit to admin dashboard
      io.to("admin").emit("guess-made", {
        playerName: req.player.name,
        guess: guess.trim(),
        isCorrect,
        roundNumber: activeRound.roundNumber,
      });

      return res.json({
        isCorrect,
        attemptsUsed: existingAttempts.length + 1,
        maxAttempts: MAX_GUESS_ATTEMPTS,
        targetName: isCorrect ? assignment.target.name : undefined,
      });
    } catch (err) {
      console.error("Guess error:", err);
      return res.status(500).json({ error: "Failed to submit guess" });
    }
  });

  // ── Public Routes ──

  // Public leaderboard (no auth — for TV display)
  app.get("/api/leaderboard", async (_req, res) => {
    try {
      const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });

      const activeRound = await prisma.round.findFirst({
        where: { status: "active" },
        orderBy: { roundNumber: "desc" },
        select: { roundNumber: true, startTime: true, endTime: true },
      });

      const leaderboard = await prisma.guessAttempt.groupBy({
        by: ["guesserPlayerId"],
        where: { isCorrect: true },
        _count: { id: true },
      });

      const entries = await Promise.all(
        leaderboard.map(async (entry) => {
          const player = await prisma.player.findUnique({
            where: { id: entry.guesserPlayerId },
            select: { name: true },
          });
          return { name: player?.name || "Unknown", score: entry._count.id };
        })
      );
      entries.sort((a, b) => b.score - a.score);

      const playerCount = await prisma.player.count();
      const completedRounds = await prisma.round.count({ where: { status: "completed" } });

      return res.json({
        gameStatus: gameState?.status || "waiting",
        playerCount,
        completedRounds,
        activeRound: activeRound
          ? {
              roundNumber: activeRound.roundNumber,
              endTime: activeRound.endTime.toISOString(),
            }
          : null,
        leaderboard: entries,
      });
    } catch (err) {
      console.error("Leaderboard error:", err);
      return res.status(500).json({ error: "Failed to get leaderboard" });
    }
  });

  // ── Admin Routes ──

  // Admin login verification
  app.post("/api/admin/login", authenticateAdmin, (_req, res) => {
    return res.json({ success: true });
  });

  // Admin dashboard data
  app.get("/api/admin/dashboard", authenticateAdmin, async (_req, res) => {
    try {
      const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });
      const players = await prisma.player.findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, fact: true, createdAt: true, lastActiveAt: true },
      });

      const activeRound = await prisma.round.findFirst({
        where: { status: "active" },
        orderBy: { roundNumber: "desc" },
        include: {
          assignments: {
            include: {
              guesser: { select: { id: true, name: true } },
              target: { select: { id: true, name: true, fact: true } },
            },
          },
        },
      });

      const rounds = await prisma.round.findMany({
        orderBy: { roundNumber: "desc" },
        take: 20,
        select: {
          id: true,
          roundNumber: true,
          startTime: true,
          endTime: true,
          status: true,
        },
      });

      // Stats
      const totalAttempts = await prisma.guessAttempt.count();
      const correctAttempts = await prisma.guessAttempt.count({ where: { isCorrect: true } });

      // Per-round stats for active round
      let activeRoundStats = null;
      if (activeRound) {
        const roundAttempts = await prisma.guessAttempt.findMany({
          where: { roundId: activeRound.id },
          include: {
            guesser: { select: { name: true } },
          },
        });
        activeRoundStats = {
          totalAttempts: roundAttempts.length,
          correctAttempts: roundAttempts.filter((a) => a.isCorrect).length,
          attempts: roundAttempts.map((a) => ({
            playerName: a.guesser.name,
            guess: a.guessText,
            isCorrect: a.isCorrect,
            time: a.createdAt,
          })),
        };
      }

      // Leaderboard
      const leaderboard = await prisma.guessAttempt.groupBy({
        by: ["guesserPlayerId"],
        where: { isCorrect: true },
        _count: { id: true },
      });

      const leaderboardWithNames = await Promise.all(
        leaderboard.map(async (entry) => {
          const player = await prisma.player.findUnique({
            where: { id: entry.guesserPlayerId },
            select: { name: true },
          });
          return { name: player?.name || "Unknown", score: entry._count.id };
        })
      );

      leaderboardWithNames.sort((a, b) => b.score - a.score);

      return res.json({
        gameStatus: gameState?.status || "waiting",
        gameMessage: gameState?.message || "",
        playerCount: players.length,
        players,
        activeRound: activeRound
          ? {
              id: activeRound.id,
              roundNumber: activeRound.roundNumber,
              startTime: activeRound.startTime.toISOString(),
              endTime: activeRound.endTime.toISOString(),
              assignments: activeRound.assignments.map((a) => ({
                guesser: a.guesser.name,
                target: a.target.name,
                targetFact: a.target.fact,
              })),
            }
          : null,
        rounds,
        stats: {
          totalAttempts,
          correctAttempts,
        },
        activeRoundStats,
        leaderboard: leaderboardWithNames,
      });
    } catch (err) {
      console.error("Dashboard error:", err);
      return res.status(500).json({ error: "Failed to get dashboard" });
    }
  });

  // Admin: Start the game
  app.post("/api/admin/start", authenticateAdmin, async (req, res) => {
    try {
      const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });
      if (gameState?.status === "running") {
        return res.status(400).json({ error: "Game is already running" });
      }

      const players = await prisma.player.findMany();
      if (players.length < 2) {
        return res.status(400).json({ error: "Need at least 2 players to start" });
      }

      // Accept optional round duration in minutes
      const durationMinutes = Number(req.body.durationMinutes);
      if (durationMinutes && durationMinutes > 0) {
        gameScheduler.setRoundDuration(durationMinutes);
      }

      await prisma.gameState.update({
        where: { id: "singleton" },
        data: { status: "running", message: "" },
      });

      await gameScheduler.startGame();

      io.emit("game-status-changed", { status: "running" });

      return res.json({ success: true });
    } catch (err) {
      console.error("Start game error:", err);
      return res.status(500).json({ error: "Failed to start game" });
    }
  });

  // Admin: Trigger next round immediately
  app.post("/api/admin/next-round", authenticateAdmin, async (req, res) => {
    try {
      const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });
      if (gameState?.status !== "running") {
        return res.status(400).json({ error: "Game is not running" });
      }

      const players = await prisma.player.findMany();
      if (players.length < 2) {
        return res.status(400).json({ error: "Need at least 2 players" });
      }

      // Accept optional round duration for the new round
      const durationMinutes = Number(req.body.durationMinutes);
      if (durationMinutes && durationMinutes > 0) {
        gameScheduler.setRoundDuration(durationMinutes);
      }

      await gameScheduler.triggerNextRound();

      return res.json({ success: true });
    } catch (err) {
      console.error("Next round error:", err);
      return res.status(500).json({ error: "Failed to start next round" });
    }
  });

  // Admin: Pause the game
  app.post("/api/admin/pause", authenticateAdmin, async (_req, res) => {
    try {
      await prisma.gameState.update({
        where: { id: "singleton" },
        data: { status: "paused" },
      });

      gameScheduler.pause();
      io.emit("game-status-changed", { status: "paused" });

      return res.json({ success: true });
    } catch (err) {
      console.error("Pause error:", err);
      return res.status(500).json({ error: "Failed to pause game" });
    }
  });

  // Admin: Resume the game
  app.post("/api/admin/resume", authenticateAdmin, async (_req, res) => {
    try {
      await prisma.gameState.update({
        where: { id: "singleton" },
        data: { status: "running" },
      });

      await gameScheduler.resume();
      io.emit("game-status-changed", { status: "running" });

      return res.json({ success: true });
    } catch (err) {
      console.error("Resume error:", err);
      return res.status(500).json({ error: "Failed to resume game" });
    }
  });

  // Admin: End the game
  app.post("/api/admin/end", authenticateAdmin, async (req, res) => {
    try {
      const message = req.body.message || "Thanks for playing!";

      // Complete any active round
      await prisma.round.updateMany({
        where: { status: "active" },
        data: { status: "completed" },
      });

      await prisma.gameState.update({
        where: { id: "singleton" },
        data: { status: "ended", message },
      });

      gameScheduler.stop();
      io.emit("game-status-changed", { status: "ended", message });

      return res.json({ success: true });
    } catch (err) {
      console.error("End game error:", err);
      return res.status(500).json({ error: "Failed to end game" });
    }
  });

  // Admin: Reset the game (clear rounds/scores, optionally clear players)
  app.post("/api/admin/reset", authenticateAdmin, async (req, res) => {
    try {
      const keepPlayers = req.body.keepPlayers !== false; // default: keep players

      gameScheduler.stop();

      // Delete in correct order to respect foreign keys
      await prisma.guessAttempt.deleteMany();
      await prisma.assignment.deleteMany();
      await prisma.round.deleteMany();

      if (!keepPlayers) {
        await prisma.player.deleteMany();
      }

      await prisma.gameState.update({
        where: { id: "singleton" },
        data: { status: "waiting", message: "" },
      });

      io.emit("game-status-changed", { status: "waiting" });

      return res.json({
        success: true,
        playersKept: keepPlayers,
        playersRemaining: await prisma.player.count(),
      });
    } catch (err) {
      console.error("Reset error:", err);
      return res.status(500).json({ error: "Failed to reset game" });
    }
  });
}
