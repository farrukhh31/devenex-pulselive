import { useState } from "react";
import type { Poll, PollResults } from "@/lib/types/poll";
import { Button, Card } from "@/components/ui";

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
      <Card className="p-8 max-w-sm mx-auto text-center" role="status">
        <span className="pulse-dot pulse-dot--signal mx-auto mb-3 block w-fit" aria-hidden="true" />
        <p className="font-display text-base font-semibold mb-1">Waiting for the host</p>
        <p className="text-sm text-ink-fg-muted">
          The next poll will appear here automatically.
        </p>
      </Card>
    );
  }

  // Results revealed — show the same bar treatment as the host view.
  if (poll.status === "revealed" && results) {
    const totalVotes = results.totalVotes || 1;
    return (
      <Card className="p-6 max-w-sm mx-auto">
        <p className="text-xs text-ink-fg-muted mb-1">Results</p>
        <p className="font-display text-base font-semibold mb-4">{poll.question}</p>
        <div className="flex flex-col gap-3" role="group" aria-label={`Results for ${poll.question}`}>
          {poll.options.map((option) => {
            const count = results.optionCounts?.[option.id] ?? 0;
            const pct = Math.round((count / totalVotes) * 100);
            const isMine = Array.isArray(myVote) && myVote.includes(option.id);
            return (
              <div key={option.id}>
                <div className="flex justify-between text-sm mb-1.5">
                  <span>
                    {option.label}
                    {isMine && <span className="text-live"> · your vote</span>}
                  </span>
                  <span className="text-ink-fg-muted">{pct}%</span>
                </div>
                <div
                  className="bg-surface-2 rounded-full h-2.5 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${option.label}: ${pct}%${isMine ? ", your vote" : ""}`}
                >
                  <div className="bar-fill h-full bg-signal rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    );
  }

  // Voted, waiting for the host to close/reveal.
  if (hasVoted) {
    return (
      <Card className="p-8 max-w-sm mx-auto text-center" role="status">
        <span className="pulse-dot mx-auto mb-3 block w-fit" aria-hidden="true" />
        <p className="font-display text-base font-semibold mb-1">Vote submitted</p>
        <p className="text-sm text-ink-fg-muted">
          Waiting for the host to reveal results.
        </p>
      </Card>
    );
  }

  // Active poll, not yet voted — the actual voting UI.
  return (
    <Card className="p-6 max-w-sm mx-auto">
      <p className="text-xs text-ink-fg-muted mb-1">
        {poll.type === "rating" ? "Rate" : "Choose your answer"}
      </p>
      <p className="font-display text-base font-semibold mb-5">{poll.question}</p>

      {poll.type === "rating" ? (
        <div className="flex justify-between gap-2 mb-5" role="radiogroup" aria-label={poll.question}>
          {Array.from(
            { length: (poll.ratingMax ?? 5) - (poll.ratingMin ?? 1) + 1 },
            (_, i) => (poll.ratingMin ?? 1) + i
          ).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              onClick={() => setRating(value)}
              className={
                rating === value
                  ? "flex-1 rounded-xl py-2.5 text-sm font-semibold bg-signal-soft border border-signal text-signal"
                  : "flex-1 rounded-xl py-2.5 text-sm border border-border-subtle text-ink-fg-muted hover:border-ink-fg-muted"
              }
            >
              {value}
            </button>
          ))}
        </div>
      ) : (
        <div
          className="flex flex-col gap-2 mb-5"
          role={poll.type === "multiple_choice" ? "group" : "radiogroup"}
          aria-label={poll.question}
        >
          {poll.options.map((option) => {
            const isSelected = selected.includes(option.id);
            return (
              <button
                key={option.id}
                type="button"
                role={poll.type === "multiple_choice" ? "checkbox" : "radio"}
                aria-checked={isSelected}
                onClick={() =>
                  poll.type === "multiple_choice"
                    ? setSelected((prev) =>
                        isSelected ? prev.filter((id) => id !== option.id) : [...prev, option.id]
                      )
                    : setSelected([option.id])
                }
                className={
                  isSelected
                    ? "text-left rounded-xl px-4 py-2.5 text-sm font-medium bg-signal-soft border border-signal text-signal"
                    : "text-left rounded-xl px-4 py-2.5 text-sm border border-border-subtle hover:border-ink-fg-muted"
                }
              >
                {isSelected && <span aria-hidden="true">✓ </span>}
                {option.label}
              </button>
            );
          })}
        </div>
      )}

      <Button
        type="button"
        onClick={() =>
          poll.type === "rating"
            ? onVote(undefined, rating ?? undefined)
            : onVote(selected)
        }
        disabled={poll.type === "rating" ? rating === null : selected.length === 0}
        className="w-full"
      >
        Submit vote
      </Button>
    </Card>
  );
}
