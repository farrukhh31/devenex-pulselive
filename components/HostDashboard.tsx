import type { Poll, PollResults } from "@/lib/types/poll";
import type { Session } from "@/lib/types/session";

interface HostDashboardProps {
  session: Session;
  activePoll: Poll;
  results: PollResults;
  participantCount: number;
  totalPolls: number;
  currentPollIndex: number; // 0-based
  onCloseVoting: () => void;
  onRevealResults: () => void;
  onExport: () => void;
}

// Pure presentational component — no socket or fetch calls in here.
// Wire this up to live state in Week 3; for now it renders whatever
// props it's given, which makes it trivial to storybook/test standalone.
export function HostDashboard({
  session,
  activePoll,
  results,
  participantCount,
  totalPolls,
  currentPollIndex,
  onCloseVoting,
  onRevealResults,
  onExport,
}: HostDashboardProps) {
  const totalVotes = results.totalVotes || 1; // avoid divide-by-zero in bars

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 max-w-xl mx-auto">
      <header className="flex items-center justify-between mb-5">
        <div>
          <p className="text-xs text-neutral-400 mb-0.5">Session code</p>
          <p className="text-xl font-medium tracking-wide">{session.joinCode}</p>
        </div>
        <div className="flex gap-2">
          <span className="text-xs px-3 py-1 rounded-full bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-200">
            {participantCount} joined
          </span>
          <span className="text-xs px-3 py-1 rounded-full bg-blue-50 text-blue-800 dark:bg-blue-900/30 dark:text-blue-200">
            {statusLabel(session.status)}
          </span>
        </div>
      </header>

      <section className="bg-neutral-50 dark:bg-neutral-800 rounded-xl p-5 mb-4">
        <p className="text-xs text-neutral-400 mb-1">
          Poll {currentPollIndex + 1} of {totalPolls} · {typeLabel(activePoll.type)}
        </p>
        <p className="text-base font-medium mb-4">{activePoll.question}</p>

        <div className="flex flex-col gap-3">
          {activePoll.options.map((option) => {
            const count = results.optionCounts?.[option.id] ?? 0;
            const pct = Math.round((count / totalVotes) * 100);
            return (
              <div key={option.id}>
                <div className="flex justify-between text-sm mb-1.5">
                  <span>{option.label}</span>
                  <span className="text-neutral-500">{pct}%</span>
                </div>
                <div className="bg-white dark:bg-neutral-900 rounded h-2.5 overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex gap-2 mb-4">
        <button onClick={onCloseVoting} className="flex-1">
          Close voting
        </button>
        <button onClick={onRevealResults} className="flex-1">
          Reveal results
        </button>
        <button onClick={onExport} className="flex-1">
          Export
        </button>
      </div>

      <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 flex gap-1.5">
        {Array.from({ length: totalPolls }).map((_, i) => (
          <div
            key={i}
            className={`w-6 h-1.5 rounded-full ${
              i === currentPollIndex
                ? "bg-blue-500"
                : i < currentPollIndex
                  ? "bg-neutral-400"
                  : "bg-neutral-200 dark:bg-neutral-700"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function statusLabel(status: Session["status"]): string {
  switch (status) {
    case "poll_active":
      return "Poll active";
    case "poll_closed":
      return "Voting closed";
    case "results_revealed":
      return "Results shown";
    case "session_ended":
      return "Ended";
    default:
      return "Lobby";
  }
}

function typeLabel(type: Poll["type"]): string {
  switch (type) {
    case "single_choice":
      return "Single choice";
    case "multiple_choice":
      return "Multiple choice";
    case "rating":
      return "Rating";
  }
}