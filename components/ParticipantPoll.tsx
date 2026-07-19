import { useState } from "react";
import type { Poll, PollResults } from "@/lib/types/poll";

interface ParticipantPollProps {
  poll: Poll | null; // null while in lobby, waiting for host to launch a poll
  results: PollResults | null; // only populated once status is 'revealed'
  myVote: string[] | number | null; // optionIds, or a rating value, or null
  onVote: (optionIds?: string[], ratingValue?: number) => void;
  hasVoted: boolean;
}

export function ParticipantPoll({
  poll,
  results,
  myVote,
  onVote,
  hasVoted,
}: ParticipantPollProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [rating, setRating] = useState<number | null>(null);

  if (!poll) {
    return (
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-8 max-w-sm mx-auto text-center">
        <p className="text-base font-medium mb-1">Waiting for the host</p>
        <p className="text-sm text-neutral-500">
          The next poll will appear here automatically.
        </p>
      </div>
    );
  }

  // Results revealed — show the same bar treatment as the host view.
  if (poll.status === "revealed" && results) {
    const totalVotes = results.totalVotes || 1;
    return (
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 max-w-sm mx-auto">
        <p className="text-xs text-neutral-400 mb-1">Results</p>
        <p className="text-base font-medium mb-4">{poll.question}</p>
        <div className="flex flex-col gap-3">
          {poll.options.map((option) => {
            const count = results.optionCounts?.[option.id] ?? 0;
            const pct = Math.round((count / totalVotes) * 100);
            const isMine = Array.isArray(myVote) && myVote.includes(option.id);
            return (
              <div key={option.id}>
                <div className="flex justify-between text-sm mb-1.5">
                  <span>
                    {option.label}
                    {isMine && <span className="text-blue-600"> · your vote</span>}
                  </span>
                  <span className="text-neutral-500">{pct}%</span>
                </div>
                <div className="bg-neutral-100 dark:bg-neutral-800 rounded h-2.5 overflow-hidden">
                  <div className="h-full bg-blue-500 rounded" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Voted, waiting for the host to close/reveal.
  if (hasVoted) {
    return (
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-8 max-w-sm mx-auto text-center">
        <p className="text-base font-medium mb-1">Vote submitted</p>
        <p className="text-sm text-neutral-500">
          Waiting for the host to reveal results.
        </p>
      </div>
    );
  }

  // Active poll, not yet voted — the actual voting UI.
  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 max-w-sm mx-auto">
      <p className="text-xs text-neutral-400 mb-1">
        {poll.type === "rating" ? "Rate" : "Choose your answer"}
      </p>
      <p className="text-base font-medium mb-5">{poll.question}</p>

      {poll.type === "rating" ? (
        <div className="flex justify-between gap-2 mb-5">
          {Array.from(
            { length: (poll.ratingMax ?? 5) - (poll.ratingMin ?? 1) + 1 },
            (_, i) => (poll.ratingMin ?? 1) + i
          ).map((value) => (
            <button
              key={value}
              onClick={() => setRating(value)}
              className={rating === value ? "flex-1 border-blue-500 text-blue-600" : "flex-1"}
            >
              {value}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2 mb-5">
          {poll.options.map((option) => {
            const isSelected = selected.includes(option.id);
            return (
              <button
                key={option.id}
                onClick={() =>
                  poll.type === "multiple_choice"
                    ? setSelected((prev) =>
                        isSelected ? prev.filter((id) => id !== option.id) : [...prev, option.id]
                      )
                    : setSelected([option.id])
                }
                className={isSelected ? "text-left border-blue-500 text-blue-600" : "text-left"}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}

      <button
        onClick={() =>
          poll.type === "rating"
            ? onVote(undefined, rating ?? undefined)
            : onVote(selected)
        }
        disabled={poll.type === "rating" ? rating === null : selected.length === 0}
        className="w-full"
      >
        Submit vote
      </button>
    </div>
  );
}