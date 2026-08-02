import { describe, expect, it, beforeEach } from "vitest";
import {
  createSession,
  getSessionByJoinCode,
  getSessionById,
  saveSession,
  deleteSession,
  _resetRegistryForTests,
} from "./session-registry";

describe("session registry", () => {
  beforeEach(() => {
    _resetRegistryForTests();
  });

  it("creates a session and finds it by join code", () => {
    const state = createSession("host_1");
    const found = getSessionByJoinCode(state.session.joinCode);
    expect(found?.session.id).toBe(state.session.id);
  });

  it("join code lookup is case-insensitive", () => {
    const state = createSession("host_1");
    const found = getSessionByJoinCode(state.session.joinCode.toLowerCase());
    expect(found?.session.id).toBe(state.session.id);
  });

  it("finds a session by id", () => {
    const state = createSession("host_1");
    const found = getSessionById(state.session.id);
    expect(found?.session.joinCode).toBe(state.session.joinCode);
  });

  it("returns undefined for an unknown join code or id", () => {
    expect(getSessionByJoinCode("NOPE1")).toBeUndefined();
    expect(getSessionById("sess_missing")).toBeUndefined();
  });

  it("saveSession persists reducer output under the same keys", () => {
    const state = createSession("host_1");
    const updated = { ...state, session: { ...state.session } };
    saveSession(updated);
    expect(getSessionByJoinCode(state.session.joinCode)).toBeDefined();
    expect(getSessionById(state.session.id)).toBeDefined();
  });

  it("deleteSession removes both index entries", () => {
    const state = createSession("host_1");
    deleteSession(state.session.id);
    expect(getSessionByJoinCode(state.session.joinCode)).toBeUndefined();
    expect(getSessionById(state.session.id)).toBeUndefined();
  });
});
