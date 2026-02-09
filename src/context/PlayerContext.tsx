import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";

interface Player {
  id: string;
  name: string;
  fact: string;
  token: string;
}

interface PlayerContextType {
  player: Player | null;
  loading: boolean;
  login: (data: { name: string; fact: string }) => Promise<void>;
  updateInfo: (data: { name: string; fact: string }) => Promise<void>;
  logout: () => void;
  error: string | null;
}

const PlayerContext = createContext<PlayerContextType | null>(null);

const TOKEN_KEY = "party-game-token";
const PLAYER_KEY = "party-game-player";

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Restore session on mount
  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    const cached = localStorage.getItem(PLAYER_KEY);

    if (token && cached) {
      try {
        const parsed = JSON.parse(cached);
        setPlayer({ ...parsed, token });
      } catch {
        // Invalid cache, try to verify token
      }

      // Verify with server
      fetch("/api/me", {
        headers: { "x-player-token": token },
      })
        .then((res) => {
          if (res.ok) return res.json();
          throw new Error("Invalid session");
        })
        .then((data) => {
          const p = { ...data, token };
          setPlayer(p);
          localStorage.setItem(PLAYER_KEY, JSON.stringify(data));
        })
        .catch(() => {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(PLAYER_KEY);
          setPlayer(null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (data: { name: string; fact: string }) => {
    setError(null);
    const res = await fetch("/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const json = await res.json();

    if (!res.ok) {
      setError(json.error || "Failed to join");
      throw new Error(json.error);
    }

    localStorage.setItem(TOKEN_KEY, json.token);
    localStorage.setItem(PLAYER_KEY, JSON.stringify({ id: json.id, name: json.name, fact: json.fact }));
    setPlayer(json);
  }, []);

  const updateInfo = useCallback(
    async (data: { name: string; fact: string }) => {
      if (!player) return;
      setError(null);

      const res = await fetch("/api/me", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-player-token": player.token,
        },
        body: JSON.stringify(data),
      });

      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "Failed to update");
        throw new Error(json.error);
      }

      const updated = { ...json, token: player.token };
      localStorage.setItem(PLAYER_KEY, JSON.stringify({ id: json.id, name: json.name, fact: json.fact }));
      setPlayer(updated);
    },
    [player]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PLAYER_KEY);
    setPlayer(null);
  }, []);

  return (
    <PlayerContext.Provider value={{ player, loading, login, updateInfo, logout, error }}>
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
}
