"use client";

import { HostDashboard } from "@/components/HostDashboard";
import { HostSetup } from "@/components/HostSetup";
import { Card, LiveDot } from "@/components/ui";
import { useHostSession } from "@/lib/client/use-host-session";

// Real host route (Step 4): everything here is driven by
// use-host-session.ts over an actual socket connection — no
// lib/state/local-session-store.ts, no "Simulate votes" button. The
// join code participants type in at /join or /session/[code] is the
// same one the server generated for this exact session.
export default function HostPage() {
  const host = useHostSession();

  if (host.isConnecting || host.isCreating) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <LiveDot label={host.isConnecting ? "Connecting…" : "Creating session…"} tone="signal" />
      </main>
    );
  }

  if (host.createError || !host.session) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <Card className="p-8 max-w-sm mx-auto text-center">
          <p className="font-display text-base font-semibold mb-1">Couldn&apos;t create a session</p>
          <p className="text-sm text-ink-fg-muted">{host.createError ?? "Unknown error."}</p>
        </Card>
      </main>
    );
  }

  const { session, activePoll } = host;

  return (
    <div className="min-h-screen py-12 px-4">
      {host.actionError && (
        <p role="alert" className="text-center text-sm text-alert mb-4">
          {host.actionError}
        </p>
      )}

      {session.status === "lobby" ? (
        <HostSetup
          session={session}
          polls={host.polls}
          participantCount={host.participantCount}
          onAddPoll={host.addPoll}
          onRemovePoll={host.removePoll}
          onLaunch={host.launch}
        />
      ) : session.status === "session_ended" ? (
        <Card className="p-8 max-w-xl mx-auto text-center">
          <p className="font-display text-base font-semibold mb-1">Session ended</p>
          <p className="text-sm text-ink-fg-muted mt-1">
            {host.polls.length} polls ran for {host.participantCount} participants.
          </p>
        </Card>
      ) : activePoll ? (
        <HostDashboard
          session={session}
          activePoll={activePoll}
          results={host.results ?? { pollId: activePoll.id, totalVotes: 0 }}
          participantCount={host.participantCount}
          totalPolls={host.polls.length}
          currentPollIndex={Math.max(host.currentPollIndex, 0)}
          hasNextPoll={host.hasNextPoll}
          onCloseVoting={host.closeVoting}
          onRevealResults={host.revealResults}
          onNextPoll={host.nextPoll}
          onEndSession={host.endSession}
          onExport={host.exportResults}
        />
      ) : null}
    </div>
  );
}
