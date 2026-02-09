import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePlayer } from "../context/PlayerContext";
import Layout from "../components/Layout";

export default function JoinPage() {
  const { player, login, updateInfo, logout } = usePlayer();
  const navigate = useNavigate();

  const [name, setName] = useState(player?.name || "");
  const [fact, setFact] = useState(player?.fact || "");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);

  // Already joined — show their info with option to change
  if (player && !editing) {
    return (
      <Layout>
        <div className="text-center space-y-6">
          <h2 className="text-2xl font-bold">Welcome back, {player.name}!</h2>
          <p className="text-purple-200">You're all set for the game.</p>

          <div className="bg-white/10 rounded-2xl p-6 text-left space-y-2">
            <p>
              <span className="font-semibold text-purple-300">Your name:</span> {player.name}
            </p>
            <p>
              <span className="font-semibold text-purple-300">Your fact:</span> {player.fact}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <button
              onClick={() => navigate("/")}
              className="w-full py-4 px-6 bg-violet-600 hover:bg-violet-500 focus:ring-4 focus:ring-violet-400 rounded-xl font-bold text-lg transition-colors focus:outline-none"
            >
              Go to Game
            </button>
            <button
              onClick={() => {
                setName(player.name);
                setFact(player.fact);
                setEditing(true);
              }}
              className="w-full py-3 px-6 bg-white/10 hover:bg-white/20 focus:ring-4 focus:ring-violet-400 rounded-xl font-medium transition-colors focus:outline-none"
            >
              Change my info
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedFact = fact.trim();

    if (!trimmedName) {
      setError("Please enter your display name.");
      return;
    }
    if (trimmedName.length > 50) {
      setError("Name must be 50 characters or fewer.");
      return;
    }
    if (!trimmedFact) {
      setError("Please share a fun fact about yourself.");
      return;
    }
    if (trimmedFact.length > 500) {
      setError("Fact must be 500 characters or fewer.");
      return;
    }
    if (!consent && !editing) {
      setError("Please confirm you're okay sharing your fact.");
      return;
    }

    setSubmitting(true);
    try {
      if (editing && player) {
        await updateInfo({ name: trimmedName, fact: trimmedFact });
        setEditing(false);
      } else {
        await login({ name: trimmedName, fact: trimmedFact });
      }
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold">{editing ? "Update Your Info" : "Join the Party Game!"}</h2>
          <p className="mt-2 text-purple-200">
            {editing ? "Change your name or fact below." : "Enter your details to start playing."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="name" className="block text-sm font-semibold text-purple-200 mb-1">
              Display Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="name"
              type="text"
              required
              maxLength={50}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-purple-300/50 focus:ring-4 focus:ring-violet-400 focus:border-transparent focus:outline-none text-lg"
              aria-describedby="name-hint"
            />
            <p id="name-hint" className="mt-1 text-xs text-purple-300/70">
              This is how other players will see you.
            </p>
          </div>

          <div>
            <label htmlFor="fact" className="block text-sm font-semibold text-purple-200 mb-1">
              A funny or obscure fact about yourself <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="fact"
              required
              maxLength={500}
              value={fact}
              onChange={(e) => setFact(e.target.value)}
              placeholder="e.g. I once ate 47 dumplings in one sitting"
              rows={3}
              className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-purple-300/50 focus:ring-4 focus:ring-violet-400 focus:border-transparent focus:outline-none text-lg resize-none"
              aria-describedby="fact-hint"
            />
            <p id="fact-hint" className="mt-1 text-xs text-purple-300/70">
              Other players will try to guess that this fact is about you. Make it fun!{" "}
              <span aria-live="polite">{fact.length}/500</span>
            </p>
          </div>

          {!editing && (
            <div className="flex items-start gap-3">
              <input
                id="consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-white/20 bg-white/10 text-violet-500 focus:ring-violet-400 focus:ring-offset-0"
              />
              <label htmlFor="consent" className="text-sm text-purple-200">
                I'm okay with sharing my fact with other party attendees during the game.
              </label>
            </div>
          )}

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
            {submitting ? "Joining..." : editing ? "Save Changes" : "Join the Game"}
          </button>

          {editing && (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="w-full py-3 px-6 bg-white/10 hover:bg-white/20 focus:ring-4 focus:ring-violet-400 rounded-xl font-medium transition-colors focus:outline-none"
            >
              Cancel
            </button>
          )}
        </form>
      </div>
    </Layout>
  );
}
