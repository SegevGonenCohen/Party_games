import type { Server } from "socket.io";
import { createAssignments } from "./game.js";
import { prisma } from "./db.js";
import { DEFAULT_ROUND_MINUTES, TOTAL_ROUNDS } from "../config.js";

const DEFAULT_ROUND_DURATION_MS = DEFAULT_ROUND_MINUTES * 60 * 1000;

export class GameScheduler {
  private io: Server;
  private roundTimer: ReturnType<typeof setTimeout> | null = null;
  private checkInterval: ReturnType<typeof setInterval> | null = null;
  private nextRoundDurationMs: number = DEFAULT_ROUND_DURATION_MS;

  constructor(io: Server) {
    this.io = io;
  }

  /** Set the duration (in minutes) that the NEXT round will use. */
  setRoundDuration(minutes: number): void {
    const clamped = Math.max(1, Math.min(480, minutes)); // 1 min – 8 hours
    this.nextRoundDurationMs = clamped * 60 * 1000;
  }

  async startGame(): Promise<void> {
    await this.startNewRound();
    this.startCheckInterval();
  }

  async resume(): Promise<void> {
    // Check if there's an active round that needs to be managed
    const activeRound = await prisma.round.findFirst({
      where: { status: "active" },
      orderBy: { roundNumber: "desc" },
    });

    if (activeRound) {
      const now = new Date();
      const timeLeft = activeRound.endTime.getTime() - now.getTime();

      if (timeLeft <= 0) {
        // Round has expired, complete it and start new one
        await this.completeRound(activeRound.id);
        const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });
        if (gameState?.status === "running") {
          await this.startNewRound();
        }
      } else {
        // Schedule round end
        this.roundTimer = setTimeout(async () => {
          await this.onRoundEnd(activeRound.id);
        }, timeLeft);
      }
    }

    this.startCheckInterval();
  }

  async triggerNextRound(): Promise<void> {
    // Complete current active round if any
    const activeRound = await prisma.round.findFirst({
      where: { status: "active" },
      orderBy: { roundNumber: "desc" },
    });

    if (activeRound) {
      await this.completeRound(activeRound.id);
    }

    // Clear existing timer
    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }

    await this.startNewRound();
  }

  pause(): void {
    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  stop(): void {
    this.pause();
  }

  private async startNewRound(): Promise<void> {
    const players = await prisma.player.findMany();
    if (players.length < 2) {
      await prisma.gameState.update({
        where: { id: "singleton" },
        data: { status: "paused", message: "Not enough players — game paused." },
      });
      this.io.emit("game-status-changed", { status: "paused", message: "Not enough players — game paused." });
      this.stop();
      return;
    }

    // Get next round number
    const lastRound = await prisma.round.findFirst({
      orderBy: { roundNumber: "desc" },
    });
    const roundNumber = (lastRound?.roundNumber ?? 0) + 1;

    const now = new Date();
    const durationMs = this.nextRoundDurationMs;
    const endTime = new Date(now.getTime() + durationMs);

    const round = await prisma.round.create({
      data: {
        roundNumber,
        startTime: now,
        endTime,
        status: "active",
      },
    });

    // Create assignments
    await createAssignments(round.id);

    // Notify all clients
    this.io.emit("round-started", {
      roundNumber: round.roundNumber,
      startTime: round.startTime.toISOString(),
      endTime: round.endTime.toISOString(),
    });

    // Schedule round end
    this.roundTimer = setTimeout(async () => {
      await this.onRoundEnd(round.id);
    }, durationMs);

    console.log(`Round ${roundNumber} started (${Math.round(durationMs / 60000)}min), ends at ${endTime.toISOString()}`);
  }

  private async onRoundEnd(roundId: string): Promise<void> {
    await this.completeRound(roundId);

    const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });

    if (gameState?.status === "running") {
      // Check if we've reached the total rounds limit
      const completedRounds = await prisma.round.count({ where: { status: "completed" } });
      if (TOTAL_ROUNDS > 0 && completedRounds >= TOTAL_ROUNDS) {
        await prisma.gameState.update({
          where: { id: "singleton" },
          data: { status: "ended", message: "All rounds complete — thanks for playing!" },
        });
        this.io.emit("game-status-changed", { status: "ended", message: "All rounds complete — thanks for playing!" });
        this.stop();
        return;
      }
      await this.startNewRound();
    }
  }

  private async completeRound(roundId: string): Promise<void> {
    const round = await prisma.round.update({
      where: { id: roundId },
      data: { status: "completed" },
    });

    // Get results for this round
    const assignments = await prisma.assignment.findMany({
      where: { roundId },
      include: {
        target: { select: { name: true, fact: true } },
        guesser: { select: { id: true } },
      },
    });

    const results: Record<string, { targetName: string; targetFact: string; guessedCorrectly: boolean }> = {};

    for (const a of assignments) {
      const correct = await prisma.guessAttempt.findFirst({
        where: { roundId, guesserPlayerId: a.guesser.id, isCorrect: true },
      });
      results[a.guesser.id] = {
        targetName: a.target.name,
        targetFact: a.target.fact,
        guessedCorrectly: !!correct,
      };
    }

    this.io.emit("round-ended", {
      roundNumber: round.roundNumber,
      results,
    });

    console.log(`Round ${round.roundNumber} completed`);
  }

  /**
   * Periodic check to handle server restarts / timer drift.
   * Every 30 seconds, check if the active round has expired.
   */
  private startCheckInterval(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }

    this.checkInterval = setInterval(async () => {
      try {
        const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });
        if (gameState?.status !== "running") return;

        const activeRound = await prisma.round.findFirst({
          where: { status: "active" },
          orderBy: { roundNumber: "desc" },
        });

        if (activeRound && new Date() > activeRound.endTime) {
          console.log("Check interval: round expired, completing...");
          if (this.roundTimer) {
            clearTimeout(this.roundTimer);
            this.roundTimer = null;
          }
          await this.onRoundEnd(activeRound.id);
        }
      } catch (err) {
        console.error("Check interval error:", err);
      }
    }, 30_000);
  }
}
