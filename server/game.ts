import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Create assignments for a new round.
 * Each player is assigned one random fact from a different player.
 * Uses a derangement-like approach: shuffle players and assign each
 * to the next one in the shuffled list (circular).
 * Also tries to avoid repeating the same target for the same guesser
 * if there are enough players.
 */
export async function createAssignments(roundId: string): Promise<void> {
  const players = await prisma.player.findMany();

  if (players.length < 2) {
    throw new Error("Need at least 2 players to create assignments");
  }

  // Get previous assignments to try to avoid repeats
  const previousAssignments = await prisma.assignment.findMany({
    select: { guesserPlayerId: true, targetPlayerId: true },
  });

  const previousTargets = new Map<string, Set<string>>();
  for (const a of previousAssignments) {
    if (!previousTargets.has(a.guesserPlayerId)) {
      previousTargets.set(a.guesserPlayerId, new Set());
    }
    previousTargets.get(a.guesserPlayerId)!.add(a.targetPlayerId);
  }

  // Try to create a good derangement (no self-assignment, minimize repeats)
  let bestAssignment: Array<{ guesserId: string; targetId: string }> | null = null;
  let bestRepeatCount = Infinity;

  for (let attempt = 0; attempt < 50; attempt++) {
    const shuffled = [...players].sort(() => Math.random() - 0.5);
    const assignment: Array<{ guesserId: string; targetId: string }> = [];
    let valid = true;
    let repeatCount = 0;

    for (let i = 0; i < shuffled.length; i++) {
      const guesser = shuffled[i];
      const target = shuffled[(i + 1) % shuffled.length];

      if (guesser.id === target.id) {
        valid = false;
        break;
      }

      if (previousTargets.get(guesser.id)?.has(target.id)) {
        repeatCount++;
      }

      assignment.push({ guesserId: guesser.id, targetId: target.id });
    }

    if (valid && repeatCount < bestRepeatCount) {
      bestAssignment = assignment;
      bestRepeatCount = repeatCount;

      if (repeatCount === 0) break;
    }
  }

  if (!bestAssignment) {
    // Fallback: simple circular assignment
    const shuffled = [...players].sort(() => Math.random() - 0.5);
    bestAssignment = shuffled.map((guesser, i) => ({
      guesserId: guesser.id,
      targetId: shuffled[(i + 1) % shuffled.length].id,
    }));
  }

  // Create assignments in database
  await prisma.assignment.createMany({
    data: bestAssignment.map((a) => ({
      roundId,
      guesserPlayerId: a.guesserId,
      targetPlayerId: a.targetId,
    })),
  });
}
