import type { Poll, PollResults } from "@/lib/types/poll";
import type { Session } from "@/lib/types/session";
import { Badge, Button, Card, LiveDot } from "@/components/ui";

interface HostDashboardProps {
  session: Session;
  activePoll: Poll;
  results: PollResults;
  participantCount: number;
  totalPolls: number;
  currentPollIndex: number; // 0-based
  hasNextPoll: boolean;
  onCloseVoting: () => void;
  onRevealResults: () => void;
  onNextPoll: () => void;
  onEndSession: () => void;
  onExport: () => void;
}

// Real-time results view — every prop here now comes from a live
// socket connection (see lib/client/use-host-session.ts), so a bar
// growing on screen means a vote genuinely just landed on the server.
export function HostDashboard({
  session,
  activePoll,
  results,
  participantCount,
  totalPolls,
  currentPollIndex,
  hasNextPoll,
  onCloseVoting,
  onRevealResults,
  onNextPoll,
  onEndSession,
  onExport,
}: HostDashboardProps) {
  const totalVotes = results.totalVotes || 1; // avoid divide-by-zero in bars
  const winningCount = Math.max(0, ...activePoll.options.map((o) => results.optionCounts?.[o.id] ?? 0));

  return (
    <Card className="p-6 max-w-xl mx-auto">
      <header className="flex items-center justify-between mb-5">
        <div>
          <p className="text-xs text-ink-fg-muted mb-0.5">Session code</p>
          <p className="font-mono text-xl font-semibold tracking-wide">{session.joinCode}</p>
        </div>
        <div className="flex gap-2 items-center">
          <LiveDot label={`${participantCount} joined`} />
          <Badge variant="signal">{statusLabel(session.status)}</Badge>
        </div>
      </header>

      <section className="bg-ink-raised border border-border-subtle rounded-2xl p-5 mb-4">
        <p className="text-xs text-ink-fg-muted mb-1">
          Poll {currentPollIndex + 1} of {totalPolls} · {typeLabel(activePoll.type)}
        </p>
        <p className="font-display text-base font-semibold mb-4">{activePoll.question}</p>

        {/* Accessible bar chart: every bar exposes its own progressbar
            semantics and the percentage is always shown as text, so
            the result never depends on color/motion alone. */}
        <div className="flex flex-col gap-3.5" role="group" aria-label={`Live results for ${activePoll.question}`}>
          {activePoll.options.map((option) => {
            const count = results.optionCounts?.[option.id] ?? 0;
            const pct = Math.round((count / totalVotes) * 100);
            const isLeading = count > 0 && count === winningCount;
            return (
              <div key={option.id}>
                <div className="flex justify-between text-sm mb-1.5">
                  <span className={isLeading ? "text-live font-medium" : ""}>
                    {option.label}
                    {isLeading && <span aria-hidden="true"> ▲</span>}
                    {isLeading && <span className="sr-only"> (leading)</span>}
                  </span>
                  <span className="text-ink-fg-muted">
                    {pct}% · {count} {count === 1 ? "vote" : "votes"}
                  </span>
                </div>
                <div
                  className="bg-surface-2 rounded-full h-2.5 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${option.label}: ${pct}%, ${count} ${count === 1 ? "vote" : "votes"}`}
                >
                  <div
                    key={count}
                    className={`bar-fill h-full rounded-full ${isLeading ? "bg-live" : "bg-signal"} bar-fill--flash`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap gap-2 mb-4">
        <Button variant="secondary" onClick={onCloseVoting} disabled={activePoll.status !== "open"} className="flex-1">
          Close voting
        </Button>
        <Button variant="secondary" onClick={onRevealResults} disabled={activePoll.status !== "closed"} className="flex-1">
          Reveal results
        </Button>
        {hasNextPoll ? (
          <Button onClick={onNextPoll} disabled={activePoll.status !== "revealed"} className="flex-1">
            Next poll
          </Button>
        ) : (
          <Button variant="danger" onClick={onEndSession} disabled={activePoll.status !== "revealed"} className="flex-1">
            End session
          </Button>
        )}
        <Button variant="secondary" onClick={onExport} className="flex-1">
          Export CSV
        </Button>
      </div>

      <div className="border-t border-border-subtle pt-3 flex gap-1.5">
        {Array.from({ length: totalPolls }).map((_, i) => (
          <div
            key={i}
            className={`w-6 h-1.5 rounded-full ${
              i === currentPollIndex
                ? "bg-signal"
                : i < currentPollIndex
                  ? "bg-live/60"
                  : "bg-surface-2"
            }`}
          />
        ))}
      </div>
    </Card>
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
