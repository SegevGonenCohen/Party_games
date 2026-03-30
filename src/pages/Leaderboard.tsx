import { useState, useEffect, useCallback } from "react";
import { useSocket } from "../context/SocketContext";
import Countdown from "../components/Countdown";
import { PARTY_NAME } from "../../config";

interface LeaderboardData {
  gameStatus: string;
  playerCount: number;
  completedRounds: number;
  activeRound: {
    roundNumber: number;
    endTime: string;
  } | null;
  leaderboard: Array<{ name: string; score: number }>;
}

export default function Leaderboard() {
  const { socket } = useSocket();
  const [data, setData] = useState<LeaderboardData | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/leaderboard");
      if (res.ok) {
        setData(await res.json());
      }
    } catch (err) {
      console.error("Leaderboard fetch error:", err);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-refresh every 10s
  useEffect(() => {
    const interval = setInterval(fetchData, 10_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Real-time updates
  useEffect(() => {
    if (!socket) return;
    const refresh = () => fetchData();
    socket.on("round-started", refresh);
    socket.on("round-ended", refresh);
    socket.on("game-status-changed", refresh);
    socket.on("guess-made", refresh);
    socket.on("player-joined", refresh);
    return () => {
      socket.off("round-started", refresh);
      socket.off("round-ended", refresh);
      socket.off("game-status-changed", refresh);
      socket.off("guess-made", refresh);
      socket.off("player-joined", refresh);
    };
  }, [socket, fetchData]);

  const maxScore = data?.leaderboard?.[0]?.score || 1;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-900 text-white p-6 sm:p-10">
      {/* Header */}
      <header className="text-center mb-8">
        <h1 className="text-3xl sm:text-5xl font-bold leading-tight">
          {PARTY_NAME}
        </h1>
        <p className="mt-2 text-xl sm:text-2xl text-sky-300">Leaderboard</p>
      </header>

      {/* Status bar */}
      <div className="flex flex-wrap items-center justify-center gap-6 mb-8 text-sky-300 text-lg">
        {data?.gameStatus === "running" && data.activeRound && (
          <div className="flex items-center gap-2">
            <span>Round {data.activeRound.roundNumber}</span>
            <span className="text-white/40">|</span>
            <Countdown targetTime={data.activeRound.endTime} onComplete={fetchData} />
          </div>
        )}
        {data?.gameStatus === "waiting" && <span>Waiting for game to start...</span>}
        {data?.gameStatus === "paused" && <span className="text-amber-300">Game paused</span>}
        {data?.gameStatus === "ended" && <span className="text-red-300">Game over!</span>}
        <div className="flex items-center gap-2">
          <span>{data?.playerCount ?? 0} players</span>
          <span className="text-white/40">|</span>
          <span>{data?.completedRounds ?? 0} rounds played</span>
        </div>
      </div>

      {/* Leaderboard */}
      <div className="flex-1 max-w-3xl w-full mx-auto">
        {!data?.leaderboard?.length ? (
          <div className="text-center py-20">
            <p className="text-2xl text-sky-300">No scores yet</p>
            <p className="mt-2 text-sky-200/60">Scores will appear here once players start guessing correctly.</p>
          </div>
        ) : (
          <ol className="space-y-3">
            {data.leaderboard.map((entry, i) => {
              const barWidth = Math.max(8, (entry.score / maxScore) * 100);
              const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : null;
              const isTop3 = i < 3;

              return (
                <li key={i} className="flex items-center gap-4">
                  {/* Rank */}
                  <span
                    className={`w-10 text-right font-bold tabular-nums ${
                      isTop3 ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl text-sky-300"
                    }`}
                  >
                    {medal || `${i + 1}.`}
                  </span>

                  {/* Bar + Name */}
                  <div className="flex-1 min-w-0">
                    <div
                      className={`rounded-lg px-4 py-2 sm:py-3 transition-all duration-500 ${
                        isTop3
                          ? "bg-gradient-to-r from-teal-600/80 to-teal-500/40"
                          : "bg-white/10"
                      }`}
                      style={{ width: `${barWidth}%`, minWidth: "fit-content" }}
                    >
                      <span
                        className={`font-semibold truncate block ${
                          isTop3 ? "text-lg sm:text-2xl" : "text-base sm:text-lg"
                        }`}
                      >
                        {entry.name}
                      </span>
                    </div>
                  </div>

                  {/* Score */}
                  <span
                    className={`font-bold tabular-nums ${
                      isTop3 ? "text-2xl sm:text-4xl text-amber-300" : "text-lg sm:text-xl text-sky-200"
                    }`}
                  >
                    {entry.score}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Footer */}
      <footer className="mt-8 text-center text-sm text-sky-300/40">
        Scan the QR code to join! &middot; /join
      </footer>
    </div>
  );
}
