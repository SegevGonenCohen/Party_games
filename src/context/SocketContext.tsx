import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { usePlayer } from "./PlayerContext";

interface SocketContextType {
  socket: Socket | null;
  connected: boolean;
}

const SocketContext = createContext<SocketContextType>({ socket: null, connected: false });

export function SocketProvider({ children }: { children: ReactNode }) {
  const { player } = usePlayer();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = io({
      autoConnect: true,
      // In dev, Vite proxies /socket.io. In prod, same origin.
    });

    s.on("connect", () => {
      setConnected(true);
      if (player?.token) {
        s.emit("authenticate", player.token);
      }
    });

    s.on("disconnect", () => setConnected(false));

    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, []);

  // Re-authenticate when player changes
  useEffect(() => {
    if (socket?.connected && player?.token) {
      socket.emit("authenticate", player.token);
    }
  }, [player?.token, socket]);

  return <SocketContext.Provider value={{ socket, connected }}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
