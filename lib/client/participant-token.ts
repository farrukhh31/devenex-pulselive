// "Anonymous per-browser identity, NOT a user account. Generated
// client-side on first join, persisted in localStorage" — this file is
// that generator, used by both the host (whose token doubles as
// session.hostId) and participants.
"use client";

const STORAGE_KEY = "pulselive_participant_token";

function randomToken(): string {
  return `p_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

// One token per browser, reused across tabs/sessions until localStorage
// is cleared — not one token per session, so a participant who
// disconnects and rejoins the same session (Week 4 scope) is
// recognizable as the same person.
export function getParticipantToken(): string {
  if (typeof window === "undefined") return randomToken(); // SSR pass, never persisted
  const existing = window.localStorage.getItem(STORAGE_KEY);
  if (existing) return existing;
  const token = randomToken();
  window.localStorage.setItem(STORAGE_KEY, token);
  return token;
}

// A host's token is generated the same way but kept separate so
// opening both /host and /session/:code in two tabs on the same
// machine never collides identities.
const HOST_STORAGE_KEY = "pulselive_host_token";

export function getHostToken(): string {
  if (typeof window === "undefined") return randomToken();
  const existing = window.localStorage.getItem(HOST_STORAGE_KEY);
  if (existing) return existing;
  const token = randomToken();
  window.localStorage.setItem(HOST_STORAGE_KEY, token);
  return token;
}
