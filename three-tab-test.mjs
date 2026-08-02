import { io } from "socket.io-client";

const URL = "http://localhost:3300";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (msg) => console.log(msg);

function emit(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function connectTab(label) {
  return new Promise((resolve) => {
    const s = io(URL, { transports: ["websocket"] });
    s.on("connect", () => {
      log(`[${label}] connected (socket ${s.id})`);
      resolve(s);
    });
  });
}

async function fetchPage(path) {
  const res = await fetch(URL + path);
  return res.status;
}

async function main() {
  log("--- Tab 1: Host ---");
  log(`GET /host -> ${await fetchPage("/host")}`);
  const host = await connectTab("Host");
  const createAck = await emit(host, "session:create", { hostId: "manual_host" });
  if (!createAck.ok) throw new Error(createAck.error);
  const { joinCode, id: sessionId } = createAck.session;
  log(`[Host] session created, join code ${joinCode}`);

  const poll1Ack = await emit(host, "poll:create", {
    sessionId,
    draft: { type: "single_choice", question: "Favorite framework?", optionLabels: ["React", "Vue", "Svelte"] },
  });
  const poll2Ack = await emit(host, "poll:create", {
    sessionId,
    draft: { type: "rating", question: "Rate this workshop", ratingMin: 1, ratingMax: 5, optionLabels: [] },
  });
  if (!poll1Ack.ok || !poll2Ack.ok) throw new Error("poll create failed");
  log(`[Host] queued 2 polls: "${poll1Ack.poll.question}" (single_choice), "${poll2Ack.poll.question}" (rating)`);

  log("\n--- Tab 2: Participant A (joins during lobby) ---");
  log(`GET /session/${joinCode} -> ${await fetchPage(`/session/${joinCode}`)}`);
  const partA = await connectTab("Participant A");
  let stateA = null;
  partA.on("session:state", (s) => (stateA = s));
  let resultsA = null;
  partA.on("results:update", (r) => (resultsA = r));
  const joinA = await emit(partA, "session:join", { joinCode, participantToken: "manual_a", displayName: "Ada" });
  if (!joinA.ok) throw new Error(joinA.error);
  log("[Participant A] joined successfully during lobby");

  log("\n[Host] launching poll 1");
  const launch1 = await emit(host, "poll:launch", { sessionId, pollId: poll1Ack.poll.id });
  if (!launch1.ok) throw new Error(launch1.error);
  await sleep(100);
  log(`[Participant A] sees active poll via broadcast: "${stateA?.activePoll?.question}" status=${stateA?.activePoll?.status}`);

  log("\n--- Tab 3: Participant B (LATE JOIN, poll already active) ---");
  log(`GET /session/${joinCode} -> ${await fetchPage(`/session/${joinCode}`)}`);
  const partB = await connectTab("Participant B");
  let stateB = null;
  partB.on("session:state", (s) => (stateB = s));
  const joinB = await emit(partB, "session:join", { joinCode, participantToken: "manual_b", displayName: "Grace" });
  if (!joinB.ok) throw new Error(joinB.error);
  await sleep(100);
  log(`[Participant B] late-joined and immediately sees active poll: "${stateB?.activePoll?.question}" status=${stateB?.activePoll?.status}`);
  if (!stateB?.activePoll || stateB.activePoll.status !== "open") {
    throw new Error("FAIL: late-joining participant did not receive the current active poll state");
  }

  log("\n[Participant A] votes React, [Participant B] votes Vue");
  const optA = poll1Ack.poll.options.find((o) => o.label === "React").id;
  const optB = poll1Ack.poll.options.find((o) => o.label === "Vue").id;
  const voteA = await emit(partA, "vote:cast", { sessionId, pollId: poll1Ack.poll.id, participantToken: "manual_a", optionIds: [optA] });
  const voteB = await emit(partB, "vote:cast", { sessionId, pollId: poll1Ack.poll.id, participantToken: "manual_b", optionIds: [optB] });
  if (!voteA.ok || !voteB.ok) throw new Error("vote failed");
  await sleep(100);
  log(`[Host] live tally received: ${JSON.stringify(resultsA ?? "not yet on A, checking B")}`);

  log("\n[Participant A] tries to vote again (duplicate)");
  const dup = await emit(partA, "vote:cast", { sessionId, pollId: poll1Ack.poll.id, participantToken: "manual_a", optionIds: [optB] });
  log(`[Participant A] duplicate vote rejected as expected: ${dup.ok === false} ("${dup.error}")`);
  if (dup.ok) throw new Error("FAIL: duplicate vote was NOT rejected");

  log("\n[Host] closes voting, reveals results");
  const close1 = await emit(host, "poll:close", { sessionId, pollId: poll1Ack.poll.id });
  const reveal1 = await emit(host, "poll:reveal", { sessionId, pollId: poll1Ack.poll.id });
  if (!close1.ok || !reveal1.ok) throw new Error("close/reveal failed");
  await sleep(100);
  log(`[Participant A] sees revealed poll status: ${stateA?.activePoll?.status}`);
  log(`[Participant B] sees revealed poll status: ${stateB?.activePoll?.status}`);

  log("\n[Host] launches poll 2 (rating)");
  const launch2 = await emit(host, "poll:launch", { sessionId, pollId: poll2Ack.poll.id });
  if (!launch2.ok) throw new Error(launch2.error);
  await sleep(100);
  log(`[Participant A] new active poll: "${stateA?.activePoll?.question}" (type=${stateA?.activePoll?.type})`);
  if (stateA?.activePoll?.id === poll1Ack.poll.id) throw new Error("FAIL: participant still seeing poll 1 after next-poll launch");

  log("\n[Participant A] rates 5, [Participant B] rates 3");
  const rateA = await emit(partA, "vote:cast", { sessionId, pollId: poll2Ack.poll.id, participantToken: "manual_a", ratingValue: 5 });
  const rateB = await emit(partB, "vote:cast", { sessionId, pollId: poll2Ack.poll.id, participantToken: "manual_b", ratingValue: 3 });
  if (!rateA.ok || !rateB.ok) throw new Error("rating vote failed");

  log("\n[Host] closes, reveals poll 2, then ends session (no more polls queued)");
  await emit(host, "poll:close", { sessionId, pollId: poll2Ack.poll.id });
  await emit(host, "poll:reveal", { sessionId, pollId: poll2Ack.poll.id });
  const endAck = await emit(host, "session:end", { sessionId });
  if (!endAck.ok) throw new Error("end failed");
  await sleep(150);
  log(`[Participant A] sees terminal status: ${stateA?.session?.status}`);
  log(`[Participant B] sees terminal status: ${stateB?.session?.status}`);
  if (stateA?.session?.status !== "session_ended" || stateB?.session?.status !== "session_ended") {
    throw new Error("FAIL: not all participants saw session_ended");
  }

  log("\n--- Extra check: joining an already-ended session ---");
  const partC = await connectTab("Participant C (post-end)");
  const joinC = await emit(partC, "session:join", { joinCode, participantToken: "manual_c", displayName: "Late" });
  log(`[Participant C] join on ended session: ok=${joinC.ok} (session status if joined: ${joinC.ok ? joinC.session.status : "n/a"})`);

  for (const s of [host, partA, partB, partC]) s.disconnect();
  log("\nTHREE-TAB MANUAL TEST PASS: ALL CHECKS PASSED");
}

main().catch((e) => {
  console.error("MANUAL TEST FAILED:", e.message);
  process.exit(1);
});
