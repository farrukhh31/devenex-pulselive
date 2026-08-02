// Integration test: a real Socket.IO server (attached to a real, if
// ephemeral, HTTP server) and a real socket.io-client connecting to
// it over localhost. This is deliberately not mocked — session:join
// is the event every later Week 3 step builds on, so it's worth
// testing the actual wire behavior once here rather than only the
// pure reducer it calls.

import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import type { Server } from "socket.io";
import { attachSocketServer } from "./socket-server";
import { createSession, getSessionById, saveSession, _resetRegistryForTests } from "./session-registry";
import { addPoll } from "@/lib/state/local-session-store";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/types/events";
import type { Session } from "@/lib/types/session";
import type { Poll } from "@/lib/types/poll";

type AppServer = Server<ClientToServerEvents, ServerToClientEvents>;
type AppClientSocket = ClientSocket<ServerToClientEvents, ClientToServerEvents>;
type JoinAck = { ok: true; session: Session } | { ok: false; error: string };

function makeClient(port: number): AppClientSocket {
  return ioClient(`http://localhost:${port}`, { forceNew: true });
}

function joinAndWaitForAck(
  client: AppClientSocket,
  joinCode: string,
  participantToken: string
): Promise<JoinAck> {
  return new Promise((resolve) => {
    client.on("connect", () => {
      client.emit("session:join", { joinCode, participantToken }, resolve);
    });
  });
}

// Polls a getter until it satisfies a predicate or the timeout elapses,
// instead of a fixed sleep — avoids the test being flaky under load
// while still failing fast when a broadcast genuinely never arrives.
async function waitFor(check: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("waitFor: condition not met in time");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe("socket-server: session:join", () => {
  let httpServer: HttpServer;
  let io: AppServer;
  let port: number;
  const clients: AppClientSocket[] = [];

  beforeEach(async () => {
    _resetRegistryForTests();
    httpServer = createServer();
    io = attachSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
  });

  afterEach(async () => {
    for (const c of clients) c.disconnect();
    clients.length = 0;
    io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it("accepts a join for an existing session and returns the session in the ack", async () => {
    const state = createSession("host_1");
    const client = makeClient(port);
    clients.push(client);

    const ack = await joinAndWaitForAck(client, state.session.joinCode, "tok_1");

    expect(ack.ok).toBe(true);
    if (ack.ok) {
      expect(ack.session.joinCode).toBe(state.session.joinCode);
    }
  });

  it("rejects a join for a join code with no session", async () => {
    const client = makeClient(port);
    clients.push(client);

    const ack = await joinAndWaitForAck(client, "ZZZZ9", "tok_1");

    expect(ack.ok).toBe(false);
    if (!ack.ok) {
      expect(ack.error).toMatch(/no session/i);
    }
  });

  it("rejects a malformed join code without touching the registry", async () => {
    const client = makeClient(port);
    clients.push(client);

    const ack = await joinAndWaitForAck(client, "a", "tok_1");

    expect(ack.ok).toBe(false);
  });

  it("broadcasts an updated participant:count to everyone in the room", async () => {
    const state = createSession("host_1");
    const clientA = makeClient(port);
    clients.push(clientA);

    const countsSeenByA: number[] = [];
    clientA.on("participant:count", (payload) => countsSeenByA.push(payload.count));

    const ackA = await joinAndWaitForAck(clientA, state.session.joinCode, "tok_a");
    expect(ackA.ok).toBe(true);

    // connect the second client only after the first has fully joined,
    // so the two handshakes never race each other
    const clientB = makeClient(port);
    clients.push(clientB);
    const ackB = await joinAndWaitForAck(clientB, state.session.joinCode, "tok_b");
    expect(ackB.ok).toBe(true);

    await waitFor(() => countsSeenByA.includes(2));

    expect(Math.max(...countsSeenByA)).toBe(2);
  });
});

// A minimal single-choice poll, in the "draft" shape addPoll expects
// (it fills in status/orderIndex itself).
function draftPoll(sessionId: string): Omit<Poll, "orderIndex" | "status"> {
  return {
    id: "poll_1",
    sessionId,
    type: "single_choice",
    question: "Best editor?",
    options: [
      { id: "opt_a", pollId: "poll_1", label: "VS Code", orderIndex: 0 },
      { id: "opt_b", pollId: "poll_1", label: "Vim", orderIndex: 1 },
    ],
  };
}

type SimpleAck = { ok: true } | { ok: false; error: string };

describe("socket-server: poll controls (launch / close / reveal)", () => {
  let httpServer: HttpServer;
  let io: AppServer;
  let port: number;
  const clients: AppClientSocket[] = [];

  beforeEach(async () => {
    _resetRegistryForTests();
    httpServer = createServer();
    io = attachSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
  });

  afterEach(async () => {
    for (const c of clients) c.disconnect();
    clients.length = 0;
    io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  function setupSessionWithPoll() {
    const created = createSession("host_1");
    const withPoll = addPoll(created, draftPoll(created.session.id));
    saveSession(withPoll);
    return withPoll;
  }

  it("lets the host launch a poll and broadcasts session:state to the room", async () => {
    const state = setupSessionWithPoll();

    const host = makeClient(port);
    clients.push(host);
    const hostAck = await joinAndWaitForAck(host, state.session.joinCode, state.session.hostId);
    expect(hostAck.ok).toBe(true);

    const participant = makeClient(port);
    clients.push(participant);
    const participantAck = await joinAndWaitForAck(participant, state.session.joinCode, "tok_p");
    expect(participantAck.ok).toBe(true);

    let sawActivePoll = false;
    participant.on("session:state", (payload) => {
      if (payload.activePoll?.status === "open") sawActivePoll = true;
    });

    const launchAck = await new Promise<SimpleAck>((resolve) => {
      host.emit("poll:launch", { sessionId: state.session.id, pollId: "poll_1" }, resolve);
    });

    expect(launchAck.ok).toBe(true);
    await waitFor(() => sawActivePoll);
  });

  it("rejects poll:launch from a socket that is not the host", async () => {
    const state = setupSessionWithPoll();

    const impostor = makeClient(port);
    clients.push(impostor);
    const ack = await joinAndWaitForAck(impostor, state.session.joinCode, "tok_not_host");
    expect(ack.ok).toBe(true);

    const launchAck = await new Promise<SimpleAck>((resolve) => {
      impostor.emit("poll:launch", { sessionId: state.session.id, pollId: "poll_1" }, resolve);
    });

    expect(launchAck.ok).toBe(false);
    if (!launchAck.ok) {
      expect(launchAck.error).toMatch(/only the host/i);
    }
  });

  it("full host flow: launch -> close -> reveal, each acked ok", async () => {
    const state = setupSessionWithPoll();

    const host = makeClient(port);
    clients.push(host);
    await joinAndWaitForAck(host, state.session.joinCode, state.session.hostId);

    const emit = (event: "poll:launch" | "poll:close" | "poll:reveal") =>
      new Promise<SimpleAck>((resolve) => {
        host.emit(event, { sessionId: state.session.id, pollId: "poll_1" }, resolve);
      });

    expect((await emit("poll:launch")).ok).toBe(true);
    expect((await emit("poll:close")).ok).toBe(true);
    expect((await emit("poll:reveal")).ok).toBe(true);
  });

  it("rejects poll:close when no poll is active (illegal transition surfaced as an ack error)", async () => {
    const state = setupSessionWithPoll();

    const host = makeClient(port);
    clients.push(host);
    await joinAndWaitForAck(host, state.session.joinCode, state.session.hostId);

    const closeAck = await new Promise<SimpleAck>((resolve) => {
      host.emit("poll:close", { sessionId: state.session.id, pollId: "poll_1" }, resolve);
    });

    expect(closeAck.ok).toBe(false);
  });

  it("rejects an action against an unknown sessionId", async () => {
    const state = setupSessionWithPoll();

    const host = makeClient(port);
    clients.push(host);
    await joinAndWaitForAck(host, state.session.joinCode, state.session.hostId);

    const ack = await new Promise<SimpleAck>((resolve) => {
      host.emit("poll:launch", { sessionId: "sess_does_not_exist", pollId: "poll_1" }, resolve);
    });

    expect(ack.ok).toBe(false);
    if (!ack.ok) {
      expect(ack.error).toMatch(/session not found/i);
    }
  });
});

type ResultsAck = { ok: true } | { ok: false; error: string };

describe("socket-server: vote:cast", () => {
  let httpServer: HttpServer;
  let io: AppServer;
  let port: number;
  const clients: AppClientSocket[] = [];

  beforeEach(async () => {
    _resetRegistryForTests();
    httpServer = createServer();
    io = attachSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
  });

  afterEach(async () => {
    for (const c of clients) c.disconnect();
    clients.length = 0;
    io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  // Creates a session with one open (launched) poll, host already
  // joined and having launched it — the state every vote:cast test
  // in this block starts from.
  async function setupOpenPoll() {
    const created = createSession("host_1");
    const withPoll = addPoll(created, draftPoll(created.session.id));
    saveSession(withPoll);

    const host = makeClient(port);
    clients.push(host);
    await joinAndWaitForAck(host, withPoll.session.joinCode, withPoll.session.hostId);
    await new Promise<SimpleAck>((resolve) => {
      host.emit("poll:launch", { sessionId: withPoll.session.id, pollId: "poll_1" }, resolve);
    });

    return withPoll;
  }

  it("accepts a vote and broadcasts results:update with the server-computed count", async () => {
    const state = await setupOpenPoll();

    const voter = makeClient(port);
    clients.push(voter);
    await joinAndWaitForAck(voter, state.session.joinCode, "tok_voter");

    const resultsSeen: { totalVotes: number; optionCounts?: Record<string, number> }[] = [];
    voter.on("results:update", (payload) => resultsSeen.push(payload));

    const voteAck = await new Promise<ResultsAck>((resolve) => {
      voter.emit(
        "vote:cast",
        { sessionId: state.session.id, pollId: "poll_1", participantToken: "tok_voter", optionIds: ["opt_a"] },
        resolve
      );
    });

    expect(voteAck.ok).toBe(true);
    await waitFor(() => resultsSeen.length > 0);
    expect(resultsSeen[0].totalVotes).toBe(1);
    expect(resultsSeen[0].optionCounts?.opt_a).toBe(1);
  });

  it("rejects a second vote from the same joined socket as a duplicate", async () => {
    const state = await setupOpenPoll();

    const voter = makeClient(port);
    clients.push(voter);
    await joinAndWaitForAck(voter, state.session.joinCode, "tok_voter");

    const castOnce = () =>
      new Promise<ResultsAck>((resolve) => {
        voter.emit(
          "vote:cast",
          { sessionId: state.session.id, pollId: "poll_1", participantToken: "tok_voter", optionIds: ["opt_a"] },
          resolve
        );
      });

    expect((await castOnce()).ok).toBe(true);
    const secondAck = await castOnce();
    expect(secondAck.ok).toBe(false);
    if (!secondAck.ok) {
      expect(secondAck.error).toMatch(/already voted/i);
    }
  });

  it("ignores a spoofed participantToken in the payload - identity comes from the joined socket", async () => {
    const state = await setupOpenPoll();

    const voter = makeClient(port);
    clients.push(voter);
    await joinAndWaitForAck(voter, state.session.joinCode, "tok_real");

    // first vote, honestly labeled
    const firstAck = await new Promise<ResultsAck>((resolve) => {
      voter.emit(
        "vote:cast",
        { sessionId: state.session.id, pollId: "poll_1", participantToken: "tok_real", optionIds: ["opt_a"] },
        resolve
      );
    });
    expect(firstAck.ok).toBe(true);

    // same socket tries to vote again, claiming to be a different
    // participant via the payload - server should still see this as
    // the same joined identity and reject it as a duplicate, not
    // count it as a second, distinct voter
    const secondAck = await new Promise<ResultsAck>((resolve) => {
      voter.emit(
        "vote:cast",
        { sessionId: state.session.id, pollId: "poll_1", participantToken: "tok_someone_else", optionIds: ["opt_b"] },
        resolve
      );
    });
    expect(secondAck.ok).toBe(false);
  });

  it("rejects a vote from a socket that never joined the session", async () => {
    const state = await setupOpenPoll();

    const voter = makeClient(port);
    clients.push(voter);
    await new Promise<void>((resolve) => voter.on("connect", () => resolve()));

    const ack = await new Promise<ResultsAck>((resolve) => {
      voter.emit(
        "vote:cast",
        { sessionId: state.session.id, pollId: "poll_1", participantToken: "tok_never_joined", optionIds: ["opt_a"] },
        resolve
      );
    });

    expect(ack.ok).toBe(false);
    if (!ack.ok) {
      expect(ack.error).toMatch(/join the session/i);
    }
  });

  it("rejects a vote against a poll that hasn't been launched yet", async () => {
    const created = createSession("host_2");
    const withPoll = addPoll(created, draftPoll(created.session.id));
    saveSession(withPoll);

    const voter = makeClient(port);
    clients.push(voter);
    await joinAndWaitForAck(voter, withPoll.session.joinCode, "tok_voter");

    const ack = await new Promise<ResultsAck>((resolve) => {
      voter.emit(
        "vote:cast",
        { sessionId: withPoll.session.id, pollId: "poll_1", participantToken: "tok_voter", optionIds: ["opt_a"] },
        resolve
      );
    });

    expect(ack.ok).toBe(false);
    if (!ack.ok) {
      expect(ack.error).toMatch(/no poll/i);
    }
  });
});

// Step 4: the handlers that let a real host build a session from
// scratch over the wire, instead of a test calling createSession()/
// addPoll() directly the way every describe block above does.
describe("socket-server: session:create / poll:create / poll:remove / session:end", () => {
  let httpServer: HttpServer;
  let io: AppServer;
  let port: number;
  const clients: AppClientSocket[] = [];

  beforeEach(async () => {
    _resetRegistryForTests();
    httpServer = createServer();
    io = attachSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
  });

  afterEach(async () => {
    for (const c of clients) c.disconnect();
    clients.length = 0;
    io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  function connectedClient(): Promise<AppClientSocket> {
    const client = makeClient(port);
    clients.push(client);
    return new Promise((resolve) => client.on("connect", () => resolve(client)));
  }

  it("creates a session, self-joins the host, and returns a real join code", async () => {
    const host = await connectedClient();

    const ack = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });

    expect(ack.ok).toBe(true);
    if (ack.ok) {
      expect(ack.session.hostId).toBe("host_1");
      expect(ack.session.status).toBe("lobby");
      expect(ack.session.joinCode).toMatch(/^[A-Z0-9]{6}$/);

      // the host's own socket should already be able to launch in this
      // session without a separate session:join call
      const withPoll = addPoll(getSessionById(ack.session.id)!, draftPoll(ack.session.id));
      saveSession(withPoll);
      const launchAck = await new Promise<SimpleAck>((resolve) => {
        host.emit("poll:launch", { sessionId: ack.session.id, pollId: "poll_1" }, resolve);
      });
      expect(launchAck.ok).toBe(true);
    }
  });

  it("lets the host add a poll to the queue and broadcasts it to the room", async () => {
    const host = await connectedClient();
    const createAck = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) return;

    const participant = makeClient(port);
    clients.push(participant);
    const joinAck = await joinAndWaitForAck(participant, createAck.session.joinCode, "tok_p");
    expect(joinAck.ok).toBe(true);

    let sawPollInBroadcast = false;
    participant.on("session:state", (payload) => {
      if (payload.polls.some((p) => p.question === "Favorite language?")) sawPollInBroadcast = true;
    });

    const pollAck = await new Promise<{ ok: true; poll: Poll } | { ok: false; error: string }>((resolve) => {
      host.emit(
        "poll:create",
        {
          sessionId: createAck.session.id,
          draft: { type: "single_choice", question: "Favorite language?", optionLabels: ["TS", "Rust"] },
        },
        resolve
      );
    });

    expect(pollAck.ok).toBe(true);
    if (pollAck.ok) {
      expect(pollAck.poll.question).toBe("Favorite language?");
      expect(pollAck.poll.status).toBe("draft");
    }
    await waitFor(() => sawPollInBroadcast);
  });

  it("rejects poll:create from a non-host socket", async () => {
    const host = await connectedClient();
    const createAck = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) return;

    const impostor = makeClient(port);
    clients.push(impostor);
    await joinAndWaitForAck(impostor, createAck.session.joinCode, "tok_impostor");

    const pollAck = await new Promise<{ ok: true; poll: Poll } | { ok: false; error: string }>((resolve) => {
      impostor.emit(
        "poll:create",
        { sessionId: createAck.session.id, draft: { type: "single_choice", question: "Sneaky?", optionLabels: ["Yes", "No"] } },
        resolve
      );
    });

    expect(pollAck.ok).toBe(false);
    if (!pollAck.ok) expect(pollAck.error).toMatch(/host/i);
  });

  it("rejects an invalid poll draft with the validator's own message", async () => {
    const host = await connectedClient();
    const createAck = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) return;

    const pollAck = await new Promise<{ ok: true; poll: Poll } | { ok: false; error: string }>((resolve) => {
      host.emit(
        "poll:create",
        { sessionId: createAck.session.id, draft: { type: "single_choice", question: "Hi", optionLabels: ["only one"] } },
        resolve
      );
    });

    expect(pollAck.ok).toBe(false);
    if (!pollAck.ok) expect(pollAck.error).toMatch(/at least/i);
  });

  it("lets the host remove a poll from the queue", async () => {
    const host = await connectedClient();
    const createAck = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) return;

    const pollAck = await new Promise<{ ok: true; poll: Poll } | { ok: false; error: string }>((resolve) => {
      host.emit(
        "poll:create",
        { sessionId: createAck.session.id, draft: { type: "single_choice", question: "Keep me?", optionLabels: ["Yes", "No"] } },
        resolve
      );
    });
    expect(pollAck.ok).toBe(true);
    if (!pollAck.ok) return;

    const removeAck = await new Promise<SimpleAck>((resolve) => {
      host.emit("poll:remove", { sessionId: createAck.session.id, pollId: pollAck.poll.id }, resolve);
    });
    expect(removeAck.ok).toBe(true);

    const state = getSessionById(createAck.session.id);
    expect(state?.polls.some((p) => p.id === pollAck.poll.id)).toBe(false);
  });

  it("rejects poll:create once the session has left the lobby", async () => {
    const host = await connectedClient();
    const createAck = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) return;

    const withPoll = addPoll(getSessionById(createAck.session.id)!, draftPoll(createAck.session.id));
    saveSession(withPoll);
    const launchAck = await new Promise<SimpleAck>((resolve) => {
      host.emit("poll:launch", { sessionId: createAck.session.id, pollId: "poll_1" }, resolve);
    });
    expect(launchAck.ok).toBe(true);

    const pollAck = await new Promise<{ ok: true; poll: Poll } | { ok: false; error: string }>((resolve) => {
      host.emit(
        "poll:create",
        { sessionId: createAck.session.id, draft: { type: "single_choice", question: "Too late?", optionLabels: ["Yes", "No"] } },
        resolve
      );
    });

    expect(pollAck.ok).toBe(false);
    if (!pollAck.ok) expect(pollAck.error).toMatch(/before the session launches/i);
  });

  it("lets the host end the session and broadcasts the terminal status", async () => {
    const host = await connectedClient();
    const createAck = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) return;

    const participant = makeClient(port);
    clients.push(participant);
    await joinAndWaitForAck(participant, createAck.session.joinCode, "tok_p");

    let sawEnded = false;
    participant.on("session:state", (payload) => {
      if (payload.session.status === "session_ended") sawEnded = true;
    });

    const endAck = await new Promise<SimpleAck>((resolve) => {
      host.emit("session:end", { sessionId: createAck.session.id }, resolve);
    });

    expect(endAck.ok).toBe(true);
    await waitFor(() => sawEnded);
  });

  it("rejects session:end from a non-host socket", async () => {
    const host = await connectedClient();
    const createAck = await new Promise<JoinAck>((resolve) => {
      host.emit("session:create", { hostId: "host_1" }, resolve);
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) return;

    const impostor = makeClient(port);
    clients.push(impostor);
    await joinAndWaitForAck(impostor, createAck.session.joinCode, "tok_impostor");

    const endAck = await new Promise<SimpleAck>((resolve) => {
      impostor.emit("session:end", { sessionId: createAck.session.id }, resolve);
    });

    expect(endAck.ok).toBe(false);
    if (!endAck.ok) expect(endAck.error).toMatch(/host/i);
  });
});
