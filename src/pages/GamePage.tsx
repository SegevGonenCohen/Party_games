import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { usePlayer } from "../context/PlayerContext";
import { useSocket } from "../context/SocketContext";
import Layout from "../components/Layout";
import Countdown from "../components/Countdown";

interface GameState {
  gameStatus: string;
  gameMessage: string;
  round: {
    id: string;
    roundNumber: number;
    startTime: string;
    endTime: string;
  } | null;
  assignment: {
    fact: string;
    attemptsUsed: number;
    maxAttempts: number;
    solved: boolean;
    guesses: Array<{ text: string; isCorrect: boolean }>;
  } | null;
  score: number;
  lastRoundResult: {
    roundNumber: number;
    targetName: string;
    targetFact: string;
    guessedCorrectly: boolean;
  } | null;
}

export default function GamePage() {
  const { player } = usePlayer();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [guess, setGuess] = useState("");
  const [guessError, setGuessError] = useState("");
  const [guessResult, setGuessResult] = useState<{ isCorrect: boolean; targetName?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchGameState = useCallback(async () => {
    if (!player?.token) return;
    try {
      const res = await fetch("/api/game-state", {
        headers: { "x-player-token": player.token },
      });
      if (res.ok) {
        const data = await res.json();
        setGameState(data);
      }
    } catch (err) {
      console.error("Failed to fetch game state:", err);
    } finally {
      setLoading(false);
    }
  }, [player?.token]);

  // Initial fetch
  useEffect(() => {
    fetchGameState();
  }, [fetchGameState]);

  // Socket events
  useEffect(() => {
    if (!socket) return;

    const onRoundStarted = () => {
      setGuess("");
      setGuessResult(null);
      setGuessError("");
      fetchGameState();
    };

    const onRoundEnded = () => {
      fetchGameState();
    };

    const onGameStatusChanged = () => {
      fetchGameState();
    };

    socket.on("round-started", onRoundStarted);
    socket.on("round-ended", onRoundEnded);
    socket.on("game-status-changed", onGameStatusChanged);
    socket.on("player-joined", fetchGameState);

    return () => {
      socket.off("round-started", onRoundStarted);
      socket.off("round-ended", onRoundEnded);
      socket.off("game-status-changed", onGameStatusChanged);
      socket.off("player-joined", fetchGameState);
    };
  }, [socket, fetchGameState]);

  // Poll as backup (every 15s)
  useEffect(() => {
    const interval = setInterval(fetchGameState, 15_000);
    return () => clearInterval(interval);
  }, [fetchGameState]);

  async function handleGuess(e: React.FormEvent) {
    e.preventDefault();
    setGuessError("");
    setGuessResult(null);

    if (!guess.trim()) {
      setGuessError("Please type a name.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/guess", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-player-token": player!.token,
        },
        body: JSON.stringify({ guess: guess.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        setGuessError(data.error || "Failed to submit guess");
        return;
      }

      setGuessResult({ isCorrect: data.isCorrect, targetName: data.targetName });
      setGuess("");
      fetchGameState();
    } catch (err) {
      setGuessError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <div className="animate-pulse text-purple-300 text-lg" role="status" aria-label="Loading">
            Loading...
          </div>
        </div>
      </Layout>
    );
  }

  // Game ended
  if (gameState?.gameStatus === "ended") {
    return (
      <Layout>
        <div className="text-center space-y-6">
          <h2 className="text-3xl font-bold">Game Over!</h2>
          <p className="text-xl text-purple-200">{gameState.gameMessage || "Thanks for playing!"}</p>
          <div className="bg-white/10 rounded-2xl p-6">
            <p className="text-lg">
              Your final score: <span className="text-3xl font-bold text-yellow-300">{gameState.score}</span>{" "}
              correct {gameState.score === 1 ? "guess" : "guesses"}
            </p>
          </div>
          <button
            onClick={() => navigate("/join")}
            className="py-3 px-6 bg-white/10 hover:bg-white/20 rounded-xl font-medium transition-colors focus:outline-none focus:ring-4 focus:ring-violet-400"
          >
            View my profile
          </button>
        </div>
      </Layout>
    );
  }

  // Waiting for game to start
  if (gameState?.gameStatus === "waiting" || gameState?.gameStatus === "paused") {
    return (
      <Layout>
        <div className="text-center space-y-6">
          <h2 className="text-2xl font-bold">
            {gameState.gameStatus === "paused" ? "Game Paused" : "Waiting for the Game to Start"}
          </h2>
          <p className="text-purple-200">
            {gameState.gameStatus === "paused"
              ? "The host has paused the game. Hang tight!"
              : "The host will start the game soon. Grab a drink and mingle!"}
          </p>
          <div className="bg-white/10 rounded-2xl p-6 inline-block">
            <p className="text-sm text-purple-300">Your score so far</p>
            <p className="text-4xl font-bold text-yellow-300">{gameState.score}</p>
          </div>
          <div>
            <button
              onClick={() => navigate("/join")}
              className="py-3 px-6 bg-white/10 hover:bg-white/20 rounded-xl font-medium transition-colors focus:outline-none focus:ring-4 focus:ring-violet-400"
            >
              Change my info
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  // Active round
  const round = gameState?.round;
  const assignment = gameState?.assignment;
  const lastResult = gameState?.lastRoundResult;

  // Show last round result briefly if they haven't seen the current round yet
  // Active round but no assignment (late joiner)
  if (round && !assignment) {
    return (
      <Layout>
        <div className="text-center space-y-6">
          <h2 className="text-2xl font-bold">Round {round.roundNumber} is underway</h2>
          <p className="text-purple-200">
            You joined after this round started. You'll get your assignment in the next round!
          </p>
          {round.endTime && (
            <div className="bg-white/10 rounded-2xl p-6">
              <p className="text-sm text-purple-300 mb-2">Next round starts in</p>
              <Countdown targetTime={round.endTime} onComplete={fetchGameState} />
            </div>
          )}
          <div className="bg-white/10 rounded-2xl p-6 inline-block">
            <p className="text-sm text-purple-300">Your score</p>
            <p className="text-4xl font-bold text-yellow-300">{gameState?.score ?? 0}</p>
          </div>
        </div>
      </Layout>
    );
  }

  // Solved this round
  if (assignment?.solved) {
    return (
      <Layout>
        <div className="text-center space-y-6">
          <div className="text-6xl" aria-hidden="true">
            🎉
          </div>
          <h2 className="text-3xl font-bold text-green-300">Correct!</h2>
          <p className="text-xl text-purple-200">You nailed it!</p>

          {/* Placeholder for image */}
          <div className="mx-auto w-48 h-48 bg-white/10 rounded-2xl flex items-center justify-center border-2 border-dashed border-purple-400/30">
            <span className="text-purple-400/50 text-sm text-center px-4">Celebration image placeholder</span>
          </div>

          {round?.endTime && (
            <div className="bg-white/10 rounded-2xl p-6">
              <p className="text-sm text-purple-300 mb-2">Next round starts in</p>
              <Countdown targetTime={round.endTime} onComplete={fetchGameState} />
            </div>
          )}

          <div className="bg-white/10 rounded-2xl p-6 inline-block">
            <p className="text-sm text-purple-300">Your score</p>
            <p className="text-4xl font-bold text-yellow-300">{gameState?.score ?? 0}</p>
          </div>
        </div>
      </Layout>
    );
  }

  // Out of attempts
  if (assignment && assignment.attemptsUsed >= assignment.maxAttempts) {
    return (
      <Layout>
        <div className="text-center space-y-6">
          <h2 className="text-2xl font-bold text-orange-300">No attempts left</h2>
          <p className="text-purple-200">
            You've used all 3 guesses this round. The answer will be revealed when the round ends.
          </p>

          <div className="bg-white/10 rounded-2xl p-6 text-left space-y-2">
            <p className="text-sm text-purple-300 font-semibold">The mystery fact was:</p>
            <p className="text-lg italic">"{assignment.fact}"</p>
            <div className="mt-3 space-y-1">
              <p className="text-sm text-purple-300 font-semibold">Your guesses:</p>
              {assignment.guesses.map((g, i) => (
                <p key={i} className="text-sm">
                  {i + 1}. {g.text} <span className="text-red-400">✗</span>
                </p>
              ))}
            </div>
          </div>

          {round?.endTime && (
            <div className="bg-white/10 rounded-2xl p-6">
              <p className="text-sm text-purple-300 mb-2">Next round starts in</p>
              <Countdown targetTime={round.endTime} onComplete={fetchGameState} />
            </div>
          )}
        </div>
      </Layout>
    );
  }

  // Active guessing
  return (
    <Layout>
      <div className="space-y-6">
        {/* Last round result notification */}
        {lastResult && (
          <div
            className={`p-4 rounded-xl text-sm ${
              lastResult.guessedCorrectly
                ? "bg-green-500/20 border border-green-400/30 text-green-200"
                : "bg-orange-500/20 border border-orange-400/30 text-orange-200"
            }`}
            role="status"
          >
            <p className="font-semibold">
              Round {lastResult.roundNumber} result:{" "}
              {lastResult.guessedCorrectly ? "You got it right!" : "The answer was " + lastResult.targetName}
            </p>
          </div>
        )}

        <div className="text-center">
          <p className="text-sm text-purple-300">
            Round {round?.roundNumber} &middot; {assignment ? assignment.maxAttempts - assignment.attemptsUsed : 3}{" "}
            {(assignment ? assignment.maxAttempts - assignment.attemptsUsed : 3) === 1 ? "attempt" : "attempts"}{" "}
            remaining
          </p>
          <h2 className="text-2xl font-bold mt-1">Who said this?</h2>
        </div>

        {/* Mystery fact card */}
        <div className="bg-white/10 rounded-2xl p-6 border border-white/10">
          <p className="text-sm text-purple-300 font-semibold mb-2" id="fact-label">
            The mystery fact:
          </p>
          <blockquote className="text-xl italic leading-relaxed" aria-labelledby="fact-label">
            "{assignment?.fact}"
          </blockquote>
        </div>

        {/* Guess result feedback */}
        {guessResult && !guessResult.isCorrect && (
          <div role="alert" className="p-3 bg-red-500/20 border border-red-400/30 rounded-xl text-red-200 text-center">
            Not quite! Try again.
          </div>
        )}

        {/* Previous guesses */}
        {assignment && assignment.guesses.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm text-purple-300 font-semibold">Your guesses:</p>
            {assignment.guesses.map((g, i) => (
              <p key={i} className="text-sm text-purple-200">
                {i + 1}. {g.text}{" "}
                <span className={g.isCorrect ? "text-green-400" : "text-red-400"} aria-label={g.isCorrect ? "correct" : "incorrect"}>
                  {g.isCorrect ? "✓" : "✗"}
                </span>
              </p>
            ))}
          </div>
        )}

        {/* Guess form */}
        <form onSubmit={handleGuess} className="space-y-3">
          <div>
            <label htmlFor="guess-input" className="sr-only">
              Your guess — who does this fact belong to?
            </label>
            <input
              id="guess-input"
              type="text"
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              placeholder="Type a name..."
              maxLength={100}
              autoComplete="off"
              className="w-full px-4 py-4 rounded-xl bg-white/10 border border-white/20 text-white placeholder-purple-300/50 focus:ring-4 focus:ring-violet-400 focus:border-transparent focus:outline-none text-lg"
              aria-describedby="guess-hint"
            />
            <p id="guess-hint" className="mt-1 text-xs text-purple-300/70">
              Guess the name of the person this fact belongs to.
            </p>
          </div>

          {guessError && (
            <div role="alert" className="p-3 bg-red-500/20 border border-red-400/30 rounded-xl text-red-200 text-sm">
              {guessError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !guess.trim()}
            className="w-full py-4 px-6 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed focus:ring-4 focus:ring-violet-400 rounded-xl font-bold text-lg transition-colors focus:outline-none"
          >
            {submitting ? "Submitting..." : "Submit Guess"}
          </button>
        </form>

        {/* Round timer */}
        {round?.endTime && (
          <div className="text-center bg-white/5 rounded-xl p-4">
            <p className="text-xs text-purple-300 mb-1">Round ends in</p>
            <Countdown targetTime={round.endTime} onComplete={fetchGameState} />
          </div>
        )}

        {/* Score */}
        <div className="text-center">
          <p className="text-sm text-purple-300">
            Score: <span className="font-bold text-yellow-300">{gameState?.score ?? 0}</span>
          </p>
        </div>
      </div>
    </Layout>
  );
}
