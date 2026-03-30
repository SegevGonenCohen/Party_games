import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../context/SocketContext";
import Layout from "../components/Layout";
import Countdown from "../components/Countdown";
import { DEFAULT_ROUND_MINUTES } from "../../config";

const ADMIN_KEY = "party-game-admin-pw";

interface DashboardData {
  gameStatus: string;
  gameMessage: string;
  playerCount: number;
  players: Array<{
    id: string;
    name: string;
    fact: string;
    createdAt: string;
    lastActiveAt: string;
  }>;
  activeRound: {
    id: string;
    roundNumber: number;
    startTime: string;
    endTime: string;
    assignments: Array<{
      guesser: string;
      target: string;
      targetFact: string;
    }>;
  } | null;
  rounds: Array<{
    id: string;
    roundNumber: number;
    startTime: string;
    endTime: string;
    status: string;
  }>;
  stats: {
    totalAttempts: number;
    correctAttempts: number;
  };
  activeRoundStats: {
    totalAttempts: number;
    correctAttempts: number;
    attempts: Array<{
      playerName: string;
      guess: string;
      isCorrect: boolean;
      time: string;
    }>;
  } | null;
  leaderboard: Array<{ name: string; score: number }>;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { socket } = useSocket();
  const password = sessionStorage.getItem(ADMIN_KEY);

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [error, setError] = useState("");
  const [endMessage, setEndMessage] = useState("Thanks for playing! What a great party!");
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetKeepPlayers, setResetKeepPlayers] = useState(true);
  const [roundMinutes, setRoundMinutes] = useState(DEFAULT_ROUND_MINUTES);

  if (!password) {
    navigate("/admin", { replace: true });
    return null;
  }

  const headers = {
    "Content-Type": "application/json",
    "x-admin-password": password,
  };

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/dashboard", { headers: { "x-admin-password": password! } });
      if (res.status === 403) {
        sessionStorage.removeItem(ADMIN_KEY);
        navigate("/admin", { replace: true });
        return;
      }
      if (res.ok) {
        setData(await res.json());
      }
    } catch (err) {
      console.error("Dashboard fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [password, navigate]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Socket events for live updates
  useEffect(() => {
    if (!socket) return;

    socket.emit("admin-join", password);

    const refresh = () => fetchDashboard();
    socket.on("round-started", refresh);
    socket.on("round-ended", refresh);
    socket.on("game-status-changed", refresh);
    socket.on("player-joined", refresh);
    socket.on("guess-made", refresh);

    return () => {
      socket.off("round-started", refresh);
      socket.off("round-ended", refresh);
      socket.off("game-status-changed", refresh);
      socket.off("player-joined", refresh);
      socket.off("guess-made", refresh);
    };
  }, [socket, password, fetchDashboard]);

  // Poll backup
  useEffect(() => {
    const interval = setInterval(fetchDashboard, 10_000);
    return () => clearInterval(interval);
  }, [fetchDashboard]);

  async function adminAction(endpoint: string, body?: any) {
    setError("");
    setActionLoading(endpoint);
    try {
      const res = await fetch(`/api/admin/${endpoint}`, {
        method: "POST",
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Action failed");
      } else {
        await fetchDashboard();
      }
    } catch {
      setError("Network error");
    } finally {
      setActionLoading("");
    }
  }

  if (loading) {
    return (
      <Layout>
        <div className="text-center py-20 text-sky-300" role="status">Loading dashboard...</div>
      </Layout>
    );
  }

  if (!data) {
    return (
      <Layout>
        <div className="text-center py-20 text-red-300">Failed to load dashboard.</div>
      </Layout>
    );
  }

  return (
    <Layout maxWidth="max-w-4xl">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">Admin Dashboard</h2>
          <span
            className={`px-3 py-1 rounded-full text-sm font-semibold ${
              data.gameStatus === "running"
                ? "bg-green-500/20 text-green-300"
                : data.gameStatus === "paused"
                ? "bg-amber-500/20 text-amber-300"
                : data.gameStatus === "ended"
                ? "bg-red-500/20 text-red-300"
                : "bg-white/10 text-sky-300"
            }`}
          >
            {data.gameStatus.charAt(0).toUpperCase() + data.gameStatus.slice(1)}
          </span>
        </div>

        {error && (
          <div role="alert" className="p-3 bg-red-500/20 border border-red-400/30 rounded-xl text-red-200 text-sm">
            {error}
          </div>
        )}

        {/* Controls */}
        <div className="bg-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="font-semibold text-sky-200">Game Controls</h3>

          {/* Round duration setting */}
          <div className="flex items-center gap-2">
            <label htmlFor="round-duration" className="text-sm text-sky-300 whitespace-nowrap">
              Round length:
            </label>
            <input
              id="round-duration"
              type="number"
              min={1}
              max={480}
              value={roundMinutes}
              onChange={(e) => setRoundMinutes(Math.max(1, Math.min(480, Number(e.target.value) || 1)))}
              className="w-20 px-2 py-1 rounded-lg bg-white/10 border border-white/20 text-white text-sm text-center focus:ring-2 focus:ring-teal-400 focus:outline-none"
              aria-describedby="round-duration-hint"
            />
            <span id="round-duration-hint" className="text-sm text-sky-300">minutes</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {data.gameStatus === "waiting" && (
              <button
                onClick={() => adminAction("start", { durationMinutes: roundMinutes })}
                disabled={!!actionLoading || data.playerCount < 2}
                className="px-4 py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 rounded-lg font-medium transition-colors focus:outline-none focus:ring-4 focus:ring-green-400"
              >
                {actionLoading === "start" ? "Starting..." : "Start Game"}
              </button>
            )}
            {data.gameStatus === "running" && (
              <>
                <button
                  onClick={() => adminAction("next-round", { durationMinutes: roundMinutes })}
                  disabled={!!actionLoading}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg font-medium transition-colors focus:outline-none focus:ring-4 focus:ring-blue-400"
                >
                  {actionLoading === "next-round" ? "Starting..." : "Start Next Round Now"}
                </button>
                <button
                  onClick={() => adminAction("pause")}
                  disabled={!!actionLoading}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg font-medium transition-colors focus:outline-none focus:ring-4 focus:ring-amber-400"
                >
                  Pause
                </button>
              </>
            )}
            {data.gameStatus === "paused" && (
              <button
                onClick={() => adminAction("resume")}
                disabled={!!actionLoading}
                className="px-4 py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 rounded-lg font-medium transition-colors focus:outline-none focus:ring-4 focus:ring-green-400"
              >
                Resume
              </button>
            )}
            {(data.gameStatus === "running" || data.gameStatus === "paused") && (
              <div className="flex items-center gap-2 w-full mt-2">
                <input
                  type="text"
                  value={endMessage}
                  onChange={(e) => setEndMessage(e.target.value)}
                  placeholder="Final message..."
                  className="flex-1 px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white text-sm focus:ring-2 focus:ring-red-400 focus:outline-none"
                  aria-label="End game message"
                />
                <button
                  onClick={() => adminAction("end", { message: endMessage })}
                  disabled={!!actionLoading}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 rounded-lg font-medium transition-colors focus:outline-none focus:ring-4 focus:ring-red-400"
                >
                  End Game
                </button>
              </div>
            )}
          </div>
          {data.gameStatus === "waiting" && data.playerCount < 2 && (
            <p className="text-sm text-amber-300">Need at least 2 players to start the game.</p>
          )}

          {/* Reset Game */}
          {(data.gameStatus === "ended" || data.gameStatus === "waiting") && (
            <div className="border-t border-white/10 pt-3 mt-3">
              {!showResetConfirm ? (
                <button
                  onClick={() => setShowResetConfirm(true)}
                  className="text-sm text-sky-300 hover:text-white underline focus:outline-none focus:ring-2 focus:ring-teal-400 rounded"
                >
                  Reset game...
                </button>
              ) : (
                <div className="space-y-3 bg-red-500/10 border border-red-400/20 rounded-xl p-4">
                  <p className="text-sm font-semibold text-red-200">
                    Are you sure? This will clear all rounds, scores, and assignments.
                  </p>
                  <label className="flex items-center gap-2 text-sm text-sky-200">
                    <input
                      type="checkbox"
                      checked={resetKeepPlayers}
                      onChange={(e) => setResetKeepPlayers(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-white/10 text-teal-500 focus:ring-teal-400"
                    />
                    Keep existing players (they won't need to re-join)
                  </label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        adminAction("reset", { keepPlayers: resetKeepPlayers });
                        setShowResetConfirm(false);
                      }}
                      disabled={!!actionLoading}
                      className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 rounded-lg font-medium text-sm transition-colors focus:outline-none focus:ring-4 focus:ring-red-400"
                    >
                      {actionLoading === "reset" ? "Resetting..." : "Confirm Reset"}
                    </button>
                    <button
                      onClick={() => setShowResetConfirm(false)}
                      className="px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg font-medium text-sm transition-colors focus:outline-none focus:ring-4 focus:ring-teal-400"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Active Round */}
        {data.activeRound && (
          <div className="bg-white/10 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sky-200">
                Round {data.activeRound.roundNumber} (Active)
              </h3>
              <Countdown targetTime={data.activeRound.endTime} onComplete={fetchDashboard} />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm" role="table" aria-label="Current round assignments">
                <thead>
                  <tr className="text-left text-sky-300 border-b border-white/10">
                    <th className="pb-2 pr-4">Guesser</th>
                    <th className="pb-2 pr-4">Target</th>
                    <th className="pb-2">Target's Fact</th>
                  </tr>
                </thead>
                <tbody>
                  {data.activeRound.assignments.map((a, i) => (
                    <tr key={i} className="border-b border-white/5">
                      <td className="py-2 pr-4">{a.guesser}</td>
                      <td className="py-2 pr-4">{a.target}</td>
                      <td className="py-2 text-sky-300 italic truncate max-w-xs">{a.targetFact}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.activeRoundStats && (
              <div className="mt-2 text-sm text-sky-300">
                <p>
                  Attempts this round: {data.activeRoundStats.totalAttempts} ({data.activeRoundStats.correctAttempts}{" "}
                  correct)
                </p>
                {data.activeRoundStats.attempts.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <p className="font-semibold">Recent guesses:</p>
                    {data.activeRoundStats.attempts
                      .slice(-10)
                      .reverse()
                      .map((a, i) => (
                        <p key={i}>
                          <span className="font-medium text-white">{a.playerName}</span> guessed "{a.guess}"{" "}
                          <span className={a.isCorrect ? "text-green-400" : "text-red-400"}>
                            {a.isCorrect ? "✓" : "✗"}
                          </span>
                        </p>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white/10 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold">{data.playerCount}</p>
            <p className="text-xs text-sky-300">Players</p>
          </div>
          <div className="bg-white/10 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold">{data.rounds.length}</p>
            <p className="text-xs text-sky-300">Rounds</p>
          </div>
          <div className="bg-white/10 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold">{data.stats.totalAttempts}</p>
            <p className="text-xs text-sky-300">Total Guesses</p>
          </div>
          <div className="bg-white/10 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold">{data.stats.correctAttempts}</p>
            <p className="text-xs text-sky-300">Correct</p>
          </div>
        </div>

        {/* Leaderboard */}
        {data.leaderboard.length > 0 && (
          <div className="bg-white/10 rounded-2xl p-4 space-y-2">
            <h3 className="font-semibold text-sky-200">Leaderboard</h3>
            <ol className="space-y-1">
              {data.leaderboard.map((entry, i) => (
                <li key={i} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="text-sky-300 mr-2">{i + 1}.</span>
                    {entry.name}
                  </span>
                  <span className="font-bold text-amber-300">{entry.score}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Players */}
        <div className="bg-white/10 rounded-2xl p-4 space-y-2">
          <h3 className="font-semibold text-sky-200">Players ({data.playerCount})</h3>
          {data.players.length === 0 ? (
            <p className="text-sm text-sky-300">No players yet.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {data.players.map((p) => (
                <div key={p.id} className="bg-white/5 rounded-lg p-3 text-sm">
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sky-300 italic">{p.fact}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Logout */}
        <div className="text-center">
          <button
            onClick={() => {
              sessionStorage.removeItem(ADMIN_KEY);
              navigate("/admin");
            }}
            className="text-sm text-sky-300 hover:text-white underline focus:outline-none focus:ring-2 focus:ring-teal-400 rounded"
          >
            Log out of admin
          </button>
        </div>
      </div>
    </Layout>
  );
}
