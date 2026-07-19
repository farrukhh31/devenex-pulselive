"use client";

import { useState } from "react";
import { HostDashboard } from "@/components/HostDashboard";
import { JoinSession } from "@/components/JoinSession";
import { ParticipantPoll } from "@/components/ParticipantPoll";
import type { Poll, PollResults } from "@/lib/types/poll";
import type { Session } from "@/lib/types/session";

// Mock data standing in for what the server will eventually send.
// This page exists so Week 1's "wireframes" are a live, running
// screen instead of a static image — swap the mock data for real
// socket state in Week 3.

const mockSession: Session = {
  id: "sess_1",
  joinCode: "7F3K2Q",
  hostId: "host_1",
  status: "poll_active",
  currentPollId: "poll_2",
  createdAt: new Date().toISOString(),
};

const mockPoll: Poll = {
  id: "poll_2",
  sessionId: "sess_1",
  type: "single_choice",
  question: "Which feature matters most to you?",
  status: "open",
  orderIndex: 1,
  options: [
    { id: "opt_1", pollId: "poll_2", label: "Real-time sync", orderIndex: 0 },
    { id: "opt_2", pollId: "poll_2", label: "Result export", orderIndex: 1 },
    { id: "opt_3", pollId: "poll_2", label: "Custom themes", orderIndex: 2 },
    { id: "opt_4", pollId: "poll_2", label: "Mobile app", orderIndex: 3 },
  ],
};

const mockResults: PollResults = {
  pollId: "poll_2",
  totalVotes: 42,
  optionCounts: { opt_1: 20, opt_2: 11, opt_3: 7, opt_4: 4 },
};

type Screen = "join" | "host" | "participant";

export default function Home() {
  const [screen, setScreen] = useState<Screen>("host");
  const [hasVoted, setHasVoted] = useState(false);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black py-12 px-4">
      <div className="max-w-xl mx-auto mb-8 flex justify-center gap-2">
        {(["join", "host", "participant"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setScreen(s)}
            className={
              screen === s
                ? "px-4 py-1.5 rounded-full text-sm bg-blue-600 text-white"
                : "px-4 py-1.5 rounded-full text-sm border border-zinc-300 dark:border-zinc-700"
            }
          >
            {s === "join" ? "Join screen" : s === "host" ? "Host dashboard" : "Participant view"}
          </button>
        ))}
      </div>

      {screen === "join" && (
        <JoinSession onJoin={(code, name) => console.log("join", code, name)} />
      )}

      {screen === "host" && (
        <HostDashboard
          session={mockSession}
          activePoll={mockPoll}
          results={mockResults}
          participantCount={42}
          totalPolls={4}
          currentPollIndex={1}
          onCloseVoting={() => console.log("close voting")}
          onRevealResults={() => console.log("reveal results")}
          onExport={() => console.log("export")}
        />
      )}

      {screen === "participant" && (
        <ParticipantPoll
          poll={mockPoll}
          results={mockResults}
          myVote={hasVoted ? ["opt_1"] : null}
          hasVoted={hasVoted}
          onVote={() => setHasVoted(true)}
        />
      )}
    </div>
  );
}
