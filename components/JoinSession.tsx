import { useState } from "react";

interface JoinSessionProps {
  onJoin: (joinCode: string, displayName?: string) => void;
  error?: string;
  isJoining?: boolean;
}

// Pure presentational component — parent owns the actual socket call
// and passes back an error string if the join fails (invalid code,
// session ended, etc).
export function JoinSession({ onJoin, error, isJoining }: JoinSessionProps) {
  const [joinCode, setJoinCode] = useState("");
  const [displayName, setDisplayName] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length === 0) return;
    onJoin(joinCode.trim().toUpperCase(), displayName.trim() || undefined);
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 max-w-sm mx-auto">
      <p className="text-xs text-neutral-400 mb-1">Join a session</p>
      <h1 className="text-lg font-medium mb-5">Enter the session code</h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value)}
          placeholder="7F3K2Q"
          maxLength={8}
          autoFocus
          className="text-center text-xl tracking-[0.2em] font-medium uppercase"
        />
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Your name (optional)"
        />

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        )}

        <button
          type="submit"
          disabled={isJoining || joinCode.trim().length === 0}
        >
          {isJoining ? "Joining…" : "Join session"}
        </button>
      </form>
    </div>
  );
}