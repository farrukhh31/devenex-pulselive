"use client";

import { useParams } from "next/navigation";
import { JoinSession } from "@/components/JoinSession";
import { ParticipantPoll } from "@/components/ParticipantPoll";
import { Card, LiveDot } from "@/components/ui";
import { useParticipantSession } from "@/lib/client/use-participant-session";

// Real participant route (Step 4): the join code lives in the URL
// itself, so a host can literally hand out "pulselive.app/session/7F3K2Q"
// instead of a code someone re-types. Driven entirely by
// use-participant-session.ts — no local-session-store.ts in the loop.
export default function SessionPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const participant = useParticipantSession(code);

  if (participant.isConnecting) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <LiveDot label="Connecting…" tone="signal" />
      </main>
    );
  }

  if (!participant.hasJoined) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <JoinSession
          fixedCode={code}
          error={participant.joinError}
          isJoining={participant.isJoining}
          onJoin={(_joinCode, displayName) => participant.join(displayName)}
        />
      </main>
    );
  }

  if (participant.session?.status === "session_ended") {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <Card className="p-8 max-w-sm mx-auto text-center">
          <p className="font-display text-base font-semibold mb-1">Session ended</p>
          <p className="text-sm text-ink-fg-muted">Thanks for taking part.</p>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12 gap-4">
      {participant.voteError && (
        <p role="alert" className="text-sm text-alert">
          {participant.voteError}
        </p>
      )}
      <ParticipantPoll
        poll={participant.activePoll}
        results={participant.results}
        myVote={participant.myVote}
        hasVoted={participant.hasVotedCurrentPoll}
        onVote={participant.vote}
      />
    </main>
  );
}
