import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";

const ADMIN_KEY = "party-game-admin-pw";

export default function AdminLogin() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Check if already logged in
  const stored = sessionStorage.getItem(ADMIN_KEY);
  if (stored) {
    navigate("/admin/dashboard", { replace: true });
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!password) {
      setError("Please enter the admin password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": password,
        },
      });

      if (!res.ok) {
        setError("Invalid password.");
        return;
      }

      sessionStorage.setItem(ADMIN_KEY, password);
      navigate("/admin/dashboard", { replace: true });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold">Admin Login</h2>
          <p className="mt-2 text-purple-200">Enter the admin password to manage the game.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="admin-password" className="block text-sm font-semibold text-purple-200 mb-1">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-purple-300/50 focus:ring-4 focus:ring-violet-400 focus:border-transparent focus:outline-none text-lg"
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div role="alert" className="p-3 bg-red-500/20 border border-red-400/30 rounded-xl text-red-200 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 px-6 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed focus:ring-4 focus:ring-violet-400 rounded-xl font-bold text-lg transition-colors focus:outline-none"
          >
            {submitting ? "Verifying..." : "Log In"}
          </button>
        </form>
      </div>
    </Layout>
  );
}
