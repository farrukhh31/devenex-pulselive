"use client";

// Everything HostSetup/HostDashboard need, driven by the real socket
// server instead of lib/state/local-session-store.ts. One
// session:state broadcast is the single source of truth for
// session + polls + activePoll — every action below fires an event
// and waits for that broadcast to come back, rather than optimistically
// patching local state, so the UI never shows something the server
// hasn't actually agreed to.

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/client/socket";
import { getHostToken } from "@/lib/client/participant-token";
import type { NewPollInput } from "@/components/CreatePoll";
import type { Poll, PollResults } from "@/lib/types/poll";
import type { Session } from "@/lib/types/session";

export interface HostSessionState {
  isConnecting: boolean;
  isCreating: boolean;
  createError: string | undefined;
  actionError: string | undefined;
  session: Session | null;
  polls: Poll[];
  activePoll: Poll | null;
  results: PollResults | null;
  participantCount: number;
  currentPollIndex: number; // 0-based, -1 if none active yet
  hasNextPoll: boolean;
  addPoll: (draft: NewPollInput) => void;
  removePoll: (pollId: string) => void;
  launch: () => void;
  closeVoting: () => void;
  revealResults: () => void;
  nextPoll: () => void;
  endSession: () => void;
  exportResults: () => void;
}

export function useHostSession(): HostSessionState {
  const socket = getSocket();
  const hostIdRef = useRef<string>(getHostToken());

  const [isConnecting, setIsConnecting] = useState(!socket.connected);
  const [isCreating, setIsCreating] = useState(true);
  const [createError, setCreateError] = useState<string | undefined>(undefined);
  const [actionError, setActionError] = useState<string | undefined>(undefined);
  const [session, setSession] = useState<Session | null>(null);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [activePoll, setActivePoll] = useState<Poll | null>(null);
  const [results, setResults] = useState<PollResults | null>(null);
  const [participantCount, setParticipantCount] = useState(0);

  // Create the session exactly once per mount, after the socket is
  // actually connected (session:create can't ack over a socket that
  // hasn't finished its handshake yet).
  useEffect(() => {
    let cancelled = false;

    function create() {
      socket.emit("session:create", { hostId: hostIdRef.current }, (res) => {
        if (cancelled) return;
        setIsCreating(false);
        if (res.ok) {
          setSession(res.session);
          setCreateError(undefined);
        } else {
          setCreateError(res.error);
        }
      });
    }

    if (socket.connected) {
      create();
    } else {
      socket.on("connect", () => {
        setIsConnecting(false);
        create();
      });
    }

    function onDisconnect() {
      setIsConnecting(true);
    }
    socket.on("disconnect", onDisconnect);

    return () => {
      cancelled = true;
      socket.off("disconnect", onDisconnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onSessionState(payload: { session: Session; polls: Poll[]; activePoll: Poll | null }) {
      setSession(payload.session);
      setPolls(payload.polls);
      setActivePoll(payload.activePoll);
    }
    function onParticipantCount(payload: { count: number }) {
      setParticipantCount(payload.count);
    }
    function onResultsUpdate(payload: PollResults) {
      setResults(payload);
    }

    socket.on("session:state", onSessionState);
    socket.on("participant:count", onParticipantCount);
    socket.on("results:update", onResultsUpdate);

    return () => {
      socket.off("session:state", onSessionState);
      socket.off("participant:count", onParticipantCount);
      socket.off("results:update", onResultsUpdate);
    };
  }, [socket]);

  const currentPollIndex = activePoll ? polls.findIndex((p) => p.id === activePoll.id) : -1;
  const hasNextPoll = polls.some((p) => p.status === "draft");
  // Results only ever apply to the poll they were computed for — a
  // stale results:update from the previous poll should never render
  // against the poll that's active now.
  const visibleResults = results && activePoll && results.pollId === activePoll.id ? results : null;

  function handleAck(res: { ok: boolean; error?: string }) {
    setActionError(res.ok ? undefined : res.error);
  }

  const addPoll = useCallback(
    (draft: NewPollInput) => {
      if (!session) return;
      socket.emit(
        "poll:create",
        {
          sessionId: session.id,
          draft: {
            type: draft.type,
            question: draft.question,
            optionLabels: draft.optionLabels,
            ratingMin: draft.ratingMin,
            ratingMax: draft.ratingMax,
          },
        },
        handleAck
      );
    },
    [session, socket]
  );

  const removePoll = useCallback(
    (pollId: string) => {
      if (!session) return;
      socket.emit("poll:remove", { sessionId: session.id, pollId }, handleAck);
    },
    [session, socket]
  );

  const launch = useCallback(() => {
    if (!session) return;
    const first = polls.find((p) => p.status === "draft");
    if (!first) return;
    socket.emit("poll:launch", { sessionId: session.id, pollId: first.id }, handleAck);
  }, [session, polls, socket]);

  const closeVotingAction = useCallback(() => {
    if (!session || !activePoll) return;
    socket.emit("poll:close", { sessionId: session.id, pollId: activePoll.id }, handleAck);
  }, [session, activePoll, socket]);

  const revealResultsAction = useCallback(() => {
    if (!session || !activePoll) return;
    socket.emit("poll:reveal", { sessionId: session.id, pollId: activePoll.id }, handleAck);
  }, [session, activePoll, socket]);

  const nextPoll = useCallback(() => {
    if (!session) return;
    const next = polls.find((p) => p.status === "draft");
    if (!next) return;
    socket.emit("poll:launch", { sessionId: session.id, pollId: next.id }, handleAck);
  }, [session, polls, socket]);

  const endSession = useCallback(() => {
    if (!session) return;
    socket.emit("session:end", { sessionId: session.id }, handleAck);
  }, [session, socket]);

  const exportResults = useCallback(() => {
    if (!activePoll) return;
    const rows: string[][] = [["option_or_rating", "votes"]];
    if (activePoll.type === "rating" && visibleResults?.ratingDistribution) {
      for (const [value, count] of Object.entries(visibleResults.ratingDistribution)) {
        rows.push([value, String(count)]);
      }
    } else if (visibleResults?.optionCounts) {
      for (const option of activePoll.options) {
        rows.push([option.label, String(visibleResults.optionCounts[option.id] ?? 0)]);
      }
    }
    const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pulselive-${session?.joinCode ?? "results"}-${activePoll.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [activePoll, visibleResults, session]);

  return {
    isConnecting,
    isCreating,
    createError,
    actionError,
    session,
    polls,
    activePoll,
    results: visibleResults,
    participantCount,
    currentPollIndex,
    hasNextPoll,
    addPoll,
    removePoll,
    launch,
    closeVoting: closeVotingAction,
    revealResults: revealResultsAction,
    nextPoll,
    endSession,
    exportResults,
  };
}
