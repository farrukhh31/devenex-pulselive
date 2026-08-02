import type { Poll } from "@/lib/types/poll";
import type { Session } from "@/lib/types/session";
import { CreatePoll, type NewPollInput } from "@/components/CreatePoll";
import { Badge, Button, Card, LiveDot } from "@/components/ui";

interface HostSetupProps {
  session: Session;
  polls: Poll[];
  participantCount: number;
  onAddPoll: (draft: NewPollInput) => void;
  onRemovePoll: (pollId: string) => void;
  onLaunch: () => void;
}

const TYPE_LABELS: Record<Poll["type"], string> = {
  single_choice: "Single choice",
  multiple_choice: "Multiple choice",
  rating: "Rating",
};

// Everything the host sees between "created the session" and
// "launched the first poll" — building the poll queue, sharing the
// join code, and waiting for participants to trickle in.
export function HostSetup({
  session,
  polls,
  participantCount,
  onAddPoll,
  onRemovePoll,
  onLaunch,
}: HostSetupProps) {
  return (
    <div className="flex flex-col gap-6">
      <Card className="p-8 max-w-xl mx-auto text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-ink-fg-muted mb-3">
          Share this code with participants
        </p>
        <p
          className="font-mono text-4xl font-semibold tracking-[0.35em] text-transparent bg-clip-text bg-gradient-to-r from-signal to-live"
          aria-label={`Session code ${session.joinCode.split("").join(" ")}`}
        >
          {session.joinCode}
        </p>
        <div className="mt-4 flex justify-center">
          <LiveDot label={`${participantCount} ${participantCount === 1 ? "participant" : "participants"} waiting`} />
        </div>
      </Card>

      <Card className="p-6 max-w-xl mx-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base font-semibold">Poll queue</h2>
          <Badge variant="signal">{polls.length}</Badge>
        </div>
        {polls.length === 0 ? (
          <p className="text-sm text-ink-fg-muted">
            No polls yet — add at least one below before launching.
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {polls.map((poll, i) => (
              <li
                key={poll.id}
                className="flex items-center justify-between gap-3 bg-surface-2 border border-border-subtle rounded-xl px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs text-ink-fg-muted">
                    {i + 1}. {TYPE_LABELS[poll.type]}
                  </p>
                  <p className="text-sm font-medium truncate">{poll.question}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onRemovePoll(poll.id)}
                  aria-label={`Remove poll: ${poll.question}`}
                  className="px-3 py-1.5 text-xs shrink-0"
                >
                  Remove
                </Button>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <CreatePoll onAddPoll={onAddPoll} />

      <div className="max-w-xl mx-auto w-full">
        <Button type="button" onClick={onLaunch} disabled={polls.length === 0} className="w-full py-3">
          Launch session — start poll 1
        </Button>
      </div>
    </div>
  );
}
