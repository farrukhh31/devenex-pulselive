# Week 3 checklist

Maps to the plan's Week 3 quality gates: live results correct, events
validated, three-browser test passed. Built in small steps rather
than all at once — see step breakdown below.

## Step 1 - Socket.IO server + session:join (done)
- [x] `server.ts` - custom server: Next.js request handling + Socket.IO
      attached to the same HTTP server, replacing `next dev`/`next start`
- [x] `lib/server/session-registry.ts` - in-memory session storage
      (joinCode -> session state), wrapping the Week 2 local-session-store
      reducer instead of duplicating its logic
- [x] `lib/server/socket-server.ts` - `attachSocketServer()`, with
      `session:join` implemented: validates the code, looks up the
      session, joins the Socket.IO room, ack's the session back,
      broadcasts `participant:count`
- [x] `package.json` - added `socket.io`, `socket.io-client`, `tsx`;
      `npm run dev`/`npm start` now boot the custom server;
      `npm run dev:next-only` kept for UI-only work without sockets
- [x] `"type": "module"` added - required so `tsx` resolves the `@/`
      path alias to a single module instance; without it the registry
      was being loaded twice (once as ESM, once as CJS) and the two
      copies had separate, disconnected `Map`s - session:join always
      failed with "no session found" even though the session existed.
      Caught by an end-to-end smoke test against the real `npm run dev`
      server, not by Vitest (Vitest's own module resolution didn't
      hit this, so `npm test` was green while the real server was
      still broken).
- [x] Tests: `lib/server/session-registry.test.ts` (6 tests),
      `lib/server/socket-server.test.ts` (4 tests, real Socket.IO
      server + real socket.io-client over localhost, not mocked)
- [x] `npm test` - 47/47 passing
- [x] `npx tsc --noEmit` - clean
- [x] `npx eslint .` - clean (same 2 pre-existing warnings as Week 2)
- [x] Verified against the actual `npm run dev` server (not just
      Vitest): home page still serves, `session:join` accepts a real
      session and rejects an unknown code

## Step 2 - poll:launch / poll:close / poll:reveal (done)
- [x] `lib/server/socket-server.ts` extended: `poll:launch`, `poll:close`,
      `poll:reveal` handlers, all going through one shared `runHostAction`
      helper (look up session -> check caller is host -> run the Week 2
      reducer -> save -> ack -> broadcast) instead of three copies of
      the same plumbing
- [x] Host identity: the host is whichever socket joined with a
      `participantToken` equal to the session's `hostId` (same
      self-join mechanism as any participant - no separate host secret
      exists in the event contract yet). Non-host callers get
      `{ ok: false, error: "Only the host can control this session." }`
- [x] Illegal actions (e.g. closing when no poll is active) surface the
      state machine's own `InvalidTransitionError` / `NoActivePollError`
      / `PollNotFoundError` message through the ack instead of a generic
      failure
- [x] `session:state` (full snapshot) and `poll:status` (lighter re-sync
      signal) broadcast to the whole room after every successful action
- [x] Tests added to `lib/server/socket-server.test.ts`: host can launch
      and the room sees `session:state` update, a non-host is rejected,
      the full launch -> close -> reveal happy path, an illegal
      `poll:close` with no active poll is rejected, an unknown
      `sessionId` is rejected - 9 socket tests total now (52/52 overall)
- [x] `npm test` - 52/52 passing (stable across repeated runs)
- [x] `npx tsc --noEmit` - clean
- [x] `npx eslint .` - clean (same 2 pre-existing warnings)
- [x] Verified against the real `npm run dev` server (not just Vitest):
      launch -> close -> reveal all ack `{ ok: true }` over an actual
      socket connection

## Step 3 - vote:cast with server-authoritative results (done)
- [x] `lib/server/socket-server.ts` extended: `vote:cast` handler
      calling the existing `castVote` reducer, then broadcasting a
      server-computed `results:update` (`computeResults`) to the whole
      room - clients never send or trust a vote count, only options/
      rating picked
- [x] Server-authoritative identity: a vote is attributed to
      `socket.data.participantToken` (set once, at `session:join`,
      never touched again) - NOT to whatever `participantToken` the
      client puts in the `vote:cast` payload. A socket can't vote
      twice by relabeling itself in the payload; the duplicate check
      is on the real joined identity
- [x] Duplicate votes rejected via `castVote`'s existing
      `DuplicateVoteError` (added to the shared `reducerErrorMessage`
      translator)
- [x] Votes against a poll that isn't currently open (`NoActivePollError`)
      or a socket that never joined (`Join the session before voting.`)
      are both rejected before touching the reducer
- [x] Tests added: happy-path vote + broadcast has the right count,
      duplicate vote from the same socket rejected, a spoofed
      `participantToken` in the payload does NOT bypass the duplicate
      check, an un-joined socket is rejected, voting before launch is
      rejected - 14 socket tests total now (57/57 overall)
- [x] `npm test` - 57/57 passing (stable across repeated runs)
- [x] `npx tsc --noEmit` - clean
- [x] `npx eslint .` - clean (same 2 pre-existing warnings)
- [x] Verified against the real `npm run dev` server: two independent
      voters cast different-looking votes, both counted correctly, a
      duplicate retry from voter 1 was rejected, and a third client
      that never voted still received the correct server-computed
      `results:update` broadcast (`{"totalVotes":2,"optionCounts":
      {"opt_a":2,"opt_b":0}}`)
- Full join/vote rate limiting (the project brief's "Rate-limit join
  and vote events") is still Week 4 scope per the plan - duplicate-vote
  rejection (this step) is the integrity control that had to exist
  before real-time voting could be called "correct" at all; throttling
  abusive repeat calls is separate hardening

## Step 4 - wire the real UI to sockets (done)
- [x] Found while starting this step: there was no way for a session
      to exist on the server at all outside a test calling
      `createSession()`/`addPoll()` directly - no `session:create`,
      no `poll:create`/`poll:remove`, and `session:end` had been in
      the event contract since Week 1 but never had a handler. Added
      all four to `lib/server/socket-server.ts` before anything else,
      since Step 4 can't wire a real UI to sockets that don't exist yet.
  - `session:create` - host provides a `hostId`, gets back a real
    session + join code, and the calling socket self-joins the room
    it just created (same mechanism a participant uses)
  - `poll:create` / `poll:remove` - build the poll queue over the
    wire, reusing `validatePollDraft` exactly as
    `lib/validation/poll-validation.ts` already said it was meant to
    be reused server-side; both host-only and lobby-only (can't edit
    the queue once a poll has launched)
  - `session:end` - now routed through the same `runHostAction`
    helper as the other host controls
  - `session:state` broadcast widened to carry the full `polls[]`
    queue, not just `activePoll` - the host lobby view needs the
    whole queue, not just whatever's currently live
- [x] `lib/client/socket.ts` - one typed Socket.IO client connection
      per browser tab, shared by both hooks below
- [x] `lib/client/participant-token.ts` - localStorage-persisted
      identity, exactly matching the comment already in
      `lib/types/poll.ts` ("generated client-side on first join,
      persisted in localStorage"); separate host/participant tokens so
      one machine can run both roles in different tabs without colliding
- [x] `lib/client/use-host-session.ts` / `use-participant-session.ts` -
      replace `lib/state/local-session-store.ts` for the UI entirely.
      Every action fires a socket event and waits for the resulting
      `session:state`/`results:update` broadcast rather than
      optimistically patching local state, so the screen never shows
      something the server hasn't actually agreed to
- [x] `app/page.tsx` - landing chooser (host / join), replacing the
      Week 2 toggle
- [x] `app/host/page.tsx` - real host route: creates a session on
      mount, renders `HostSetup` -> `HostDashboard` -> ended screen
      off the real session status
- [x] `app/join/page.tsx` + `app/session/[code]/page.tsx` - the join
      code now lives in the URL (`/session/7F3K2Q`); `/join` just
      collects a code and hands off, so a shared link and a typed-in
      code land on the same route
- [x] Removed the "Simulate 5 votes" demo button - both browser tabs
      in the smoke test below cast real votes over real sockets
- [x] Visual pass on all five components (`HostSetup`, `HostDashboard`,
      `ParticipantPoll`, `JoinSession`, `CreatePoll`) plus a shared
      `components/ui.tsx`: dark stage-lit backdrop, violet/teal token
      system, and a signature "pulse ring" live indicator (the
      product's own name, made literal) on anything actually live -
      connection status, the active-poll badge. Accessible bar charts:
      every result exposes real `progressbar` semantics and the
      percentage as text, never color/motion alone; a small
      leading-answer marker is a `▲` glyph, not just a color change
- [x] Tests added to `lib/server/socket-server.test.ts` for the four
      new handlers: create + self-join, add a poll and see it in the
      room's broadcast, reject a non-host add, reject an invalid
      draft with the validator's own message, remove a poll, reject
      adding once the session has left the lobby, end the session and
      see the terminal status land on a participant, reject a
      non-host end - 8 new tests, 22 socket tests total now (65/65
      overall)
- [x] `npm test` - 65/65 passing (stable across 3 repeated runs)
- [x] `npx tsc --noEmit` - clean
- [x] `npx eslint .` - clean (same 2 pre-existing warnings as every
      prior step; fixed several `react-hooks` compiler-rule violations
      in the two new hooks along the way - no `setState` inside a bare
      effect body, no reading a ref during render - by deriving
      `visibleResults`/`myVote` from state at render time instead)
- [x] Verified against the real custom server (`PORT=3200 npx tsx
      server.ts`, i.e. the actual `npm run dev` process, not just
      Vitest's in-process server): a script using real
      `socket.io-client` connections drove the entire path end to end
      - `session:create` -> `poll:create` -> two participants
      `session:join` -> `poll:launch` -> two real `vote:cast` calls ->
      correct server-computed `results:update` -> duplicate vote
      correctly rejected -> `poll:close` -> `poll:reveal` ->
      `session:end` -> the terminal `session_ended` status landing on
      the participant's own `session:state` listener. All four routes
      (`/`, `/host`, `/join`, `/session/[code]`) also confirmed
      serving 200 from that same running server
- [x] `npx next build` was attempted for a stronger static check than
      `tsc`, but failed in this sandbox on an unrelated cause: the
      three Google Fonts (Space Grotesk, Inter, JetBrains Mono) can't
      be fetched from this network-restricted environment at all
      (confirmed by testing the pre-existing Geist fonts the same
      way - same failure, not something this step introduced). `next
      dev` tolerates this and falls back to a system font with a
      warning, which is how the smoke test above was able to run; a
      real dev machine with normal internet access won't hit this at
      all. Worth re-running `npx next build` for real once this is on
      a machine with unrestricted network, before Week 6's deploy step.

## Step 5 - three-browser test + rate limiting note (done)
- [x] Manual test pass: host in one connection, two participants in
      two others (a third, no-real-browser-available in this sandbox,
      so run as three independent `socket.io-client` connections +
      real `fetch` calls against the actual `npm run dev` process —
      the same three separate clients three browser tabs would be,
      just driven by a script instead of a mouse). Full write-up with
      all 11 steps and results is in `README.md` under "Manual
      three-browser test pass"
- [x] Covered: lobby join, poll launch, a genuine **late join**
      (Participant B joins after poll 1 is already open and
      immediately receives the correct in-progress state), two
      real votes with the server computing the tally, a rejected
      duplicate vote, close, reveal, a second poll of a different
      type (rating) to exercise "next poll", both participants'
      state clearing correctly between polls, and session end landing
      on both participants' own listeners
- [x] Found one thing worth flagging rather than silently fixing:
      joining a join code **after** the session has ended currently
      succeeds (no status guard in `joinSession`) and the UI shows the
      "Session ended" screen correctly - but whether that should
      instead be a hard rejection is a product call, not something to
      decide inside a testing step. Written up as a finding in
      `README.md`'s Known Limitations, left for Week 4
- [x] Write-up added to `README.md`: the Testing notes section now has
      the full manual-pass procedure and results, Project
      structure/Setup instructions were brought back in sync with the
      real Step 4 architecture (they'd been describing the Week 2
      local-store demo since this file predates Step 4's page/hook
      rewrite), and Known Limitations was rewritten for what's
      actually still true today instead of Week 2's list
- [x] Noted what's still deferred to Week 4 (in both `README.md` and
      here): real rate limiting on `session:join`/`vote:cast` -
      duplicate-vote *integrity* is enforced and tested, but
      throttling repeated calls from one client is separate hardening
      that hasn't been built - and reconnect handling, since a
      dropped socket has no memory of `participantToken` today (this
      is a different mechanism from late-join, which already works
      with no extra code, as tested above)

## End of day (step 1)
- [x] Push step 1
- [x] Progress note: Socket.IO server is live, session:join works
      end-to-end against a real running server (not just tests);
      found and fixed a module-duplication bug that Vitest didn't
      catch, worth remembering for later steps too.

## End of day (step 2)
- [x] Push step 2
- [x] Progress note: host controls (launch/close/reveal) are live over
      real sockets, authorized to the session's host only, illegal
      transitions rejected with the state machine's own error message,
      state broadcast to the whole room; verified against the real dev
      server again after Step 1's module-duplication lesson.

## End of day (step 3)
- [x] Push step 3
- [x] Progress note: voting is real and server-authoritative end to
      end - counts always come from the server's own tally, identity
      comes from the socket that joined (not the payload), duplicates
      rejected. Verified with two independent voters against the real
      dev server, not just Vitest. Next: step 4 (wire the actual
      React components to these sockets instead of the local store).

## End of day (step 4)
- [x] Push step 4
- [x] Progress note: the app runs entirely over real sockets now -
      `lib/state/local-session-store.ts` isn't imported by any
      component or page anymore, only by the server and its own
      tests. Had to add four handlers (`session:create`,
      `poll:create`, `poll:remove`, `session:end`) that Step 4 turned
      out to depend on but hadn't existed since Week 1. Verified with
      a real `socket.io-client` script against the actual `npm run
      dev` process (not Vitest) driving the full create -> join ->
      launch -> vote -> reveal -> end path across three real socket
      connections. Also did a visual pass (dark stage-lit theme,
      pulse-ring live indicator, accessible bar charts) since the
      components were being touched for real wiring anyway. Next:
      step 5, the actual three-browser-tab manual pass and README
      write-up.

## Week 3 - done
- [x] All five steps pushed
- [x] Quality gates from the plan: live results correct (server-
      authoritative, tested both automatically and in the manual
      pass), events validated (every handler checks caller identity,
      session existence, and state-machine legality before touching
      anything), three-browser test passed (Step 5, with the one
      caveat that this sandbox has no real browser available, so it
      ran as three independent real socket/HTTP clients instead of
      three literal browser tabs - worth one actual manual pass with
      real tabs before Friday's demo, since that's the one thing this
      write-up can't fully stand in for)
- [x] `npm test` - 65/65, `tsc --noEmit` clean, `eslint` clean (2
      pre-existing warnings, unchanged since Week 2)
- Carried into Week 4 per the plan: reconnect handling, rate limiting
  on join/vote, and the open question (flagged in Step 5, not decided
  here) of whether joining an already-ended session should be
  rejected outright
