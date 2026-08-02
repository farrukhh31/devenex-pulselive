// Server-side session storage. Week 3 scope: in-memory only (a single
// Node process holds every live session in a Map). This is the thing
// the project brief calls out as "PostgreSQL or Redis optional" — an
// in-memory registry is enough to make sockets real and pass the
// three-browser test; swapping the Map below for Postgres/Redis later
// does not change any socket-handler code, because everything already
// goes through these functions instead of touching state directly.
//
// Reuses the exact same LocalSessionState shape and reducer functions
// from Week 2's lib/state/local-session-store.ts — the "local" store
// was deliberately written as pure functions over a state object so
// the server could drive it instead of a React component.

import type { LocalSessionState } from "@/lib/state/local-session-store";
import { createLocalSession } from "@/lib/state/local-session-store";

// joinCode -> session state. joinCode is what participants type in,
// so it's the natural lookup key on the hot path (join, vote).
const sessionsByJoinCode = new Map<string, LocalSessionState>();
// sessionId -> joinCode, so host-side calls that only have sessionId
// (from lib/types/events.ts payloads) can find the same record.
const joinCodeBySessionId = new Map<string, string>();

export function createSession(hostId: string): LocalSessionState {
  const state = createLocalSession(hostId);
  sessionsByJoinCode.set(state.session.joinCode, state);
  joinCodeBySessionId.set(state.session.id, state.session.joinCode);
  return state;
}

export function getSessionByJoinCode(joinCode: string): LocalSessionState | undefined {
  return sessionsByJoinCode.get(joinCode.trim().toUpperCase());
}

export function getSessionById(sessionId: string): LocalSessionState | undefined {
  const joinCode = joinCodeBySessionId.get(sessionId);
  if (!joinCode) return undefined;
  return sessionsByJoinCode.get(joinCode);
}

// Every mutating socket handler follows the same pattern: look up the
// current state, run one of the Week 2 reducer functions, save the
// result back here. Centralizing the save step means there's exactly
// one place that ever writes to the Maps above.
export function saveSession(state: LocalSessionState): void {
  sessionsByJoinCode.set(state.session.joinCode, state);
  joinCodeBySessionId.set(state.session.id, state.session.joinCode);
}

export function deleteSession(sessionId: string): void {
  const joinCode = joinCodeBySessionId.get(sessionId);
  if (!joinCode) return;
  sessionsByJoinCode.delete(joinCode);
  joinCodeBySessionId.delete(sessionId);
}

// Test-only escape hatch: Vitest reuses one module instance across
// tests in a file, so without this, session state from one test can
// leak into the next.
export function _resetRegistryForTests(): void {
  sessionsByJoinCode.clear();
  joinCodeBySessionId.clear();
}
