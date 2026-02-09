import { Routes, Route, Navigate } from "react-router-dom";
import { PlayerProvider, usePlayer } from "./context/PlayerContext";
import { SocketProvider } from "./context/SocketContext";
import JoinPage from "./pages/JoinPage";
import GamePage from "./pages/GamePage";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";

function PlayerRoutes() {
  const { player } = usePlayer();

  if (!player) {
    return <Navigate to="/join" replace />;
  }

  return <GamePage />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/join" element={<JoinPage />} />
      <Route path="/admin" element={<AdminLogin />} />
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/" element={<PlayerRoutes />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <PlayerProvider>
      <SocketProvider>
        <div className="min-h-screen bg-gradient-to-br from-violet-950 via-purple-900 to-fuchsia-900 text-white">
          <AppRoutes />
        </div>
      </SocketProvider>
    </PlayerProvider>
  );
}
