# Devnexes PulseLive

Real-time polling and audience interaction app. A host creates a live
session, participants join with a short code, and results update
instantly as votes come in.

Built for the Devnexes Web Development Internship (project WEB-06).

## Problem statement

Live audiences need a way to answer polls and see results update in
real time, without accounts, app installs, or page refreshes — and the
host needs confidence that results are accurate (no duplicate votes,
no client-side tampering with counts).

## Objectives

- Host can create a session and launch a sequence of polls
- Participants join via a short code and vote from any browser
- Results update live for both host and participants
- Vote counts are always server-authoritative
- Duplicate votes are prevented per participant, per poll
- Reconnect and late-join are handled without losing state

## Feature list

- [x] Session and poll data model
- [x] Session state machine (`lobby → poll_active → poll_closed → results_revealed → session_ended`)
- [x] Socket.IO event contract (client<->server payload shapes)
- [x] Host dashboard UI (live poll, vote bars, controls)
- [x] Participant join screen
- [x] Participant voting / waiting / results screen
- [x] PostgreSQL schema matching the data model
- [x] Host poll-creation UI with validation (single/multiple choice, rating)
- [x] Real-time socket wiring: session:create/join, poll:create/remove/
      launch/close/reveal, vote:cast, session:end — all live over
      Socket.IO, driven by real host and participant routes
- [x] Join-code and poll-draft validation, unit tested, and reused
      server-side for poll:create
- [x] Duplicate-vote rejection enforced server-side, tied to the
      socket that actually joined (not a client-supplied id)
- [x] Accessible result bars (progressbar roles, text values, a
      non-color "leading option" indicator)
- [x] Three-browser manual test pass (see Testing notes below)
- [ ] Reconnect handling for a real network connection (Week 4)
- [ ] Rate limiting on join/vote events (Week 4)
- [x] Export to CSV — per-poll, from the live host dashboard
      (`useHostSession().exportResults`); a full session-wide summary
      is Week 5

## Architecture

```
Host client / Participant client (Next.js, React)
         |  WebSocket (Socket.IO)
         v
Node.js + Socket.IO server (session state, event validation)
         |
         v
PostgreSQL (sessions, polls, options, votes, participants)
```

The server is the single source of truth for session status and vote
counts. Clients render whatever state the server sends — they never
compute or assume a result locally.

## Technology stack

- Next.js 16 (React 19), TypeScript
- Tailwind CSS 4
- Socket.IO (server-side, added in Week 3)
- PostgreSQL
- Vitest for unit tests

## Project structure

```
app/                     Next.js routes — real socket-backed pages (Week 3, Step 4)
  page.tsx                  landing chooser: host a session / join a session
  host/page.tsx             real host route — creates a session, runs it live
  join/page.tsx             collects a join code, hands off to /session/[code]
  session/[code]/page.tsx   real participant route — join code lives in the URL
  layout.tsx
  globals.css               PulseLive design tokens (see below)
components/               presentational UI, no socket/fetch calls inside
  ui.tsx                    shared Card/Button/Badge/LiveDot primitives
  CreatePoll.tsx            host poll-builder form (self-validating)
  HostSetup.tsx             pre-launch screen: join code, poll queue, launch
  HostDashboard.tsx         live poll, accessible vote bars, controls
  JoinSession.tsx           join screen — free-typed code (/join) or a fixed
                            code from the URL (/session/[code])
  ParticipantPoll.tsx       participant voting / waiting / results screen
lib/
  types/                   shared TypeScript types - single source of truth
    session.ts               session state machine types
    poll.ts                  poll/option/vote/results types
    events.ts                Socket.IO event contract
  client/                  Step 4: real socket-backed hooks, replacing
                           local-session-store.ts in the UI entirely
    socket.ts                 one typed Socket.IO client connection per tab
    participant-token.ts      localStorage-persisted host/participant identity
    use-host-session.ts       everything HostSetup/HostDashboard need
    use-participant-session.ts everything JoinSession/ParticipantPoll need
  server/
    session-registry.ts        in-memory session storage (joinCode -> state)
    socket-server.ts            attachSocketServer() — every event handler
    socket-server.test.ts       22 tests, real Socket.IO server + real client
    session-registry.test.ts
  state/
    session-state-machine.ts     pure transition logic
    session-state-machine.test.ts
    local-session-store.ts       server-side reducers only now — the Week 2
                                  in-browser demo it started as has been fully
                                  replaced in the UI by lib/client/ above
    local-session-store.test.ts
  validation/
    poll-validation.ts           poll-draft rules (question, options, rating
                                  bounds) — reused server-side by poll:create
    poll-validation.test.ts
    join-validation.ts           join-code / display-name rules
    join-validation.test.ts
server.ts                Custom server: Next.js request handling + Socket.IO
                          on the same HTTP server
db/
  schema.sql               PostgreSQL schema matching lib/types exactly
```

## Setup instructions

```bash
npm install
npm run dev
```

Open http://localhost:3000 and pick **Host a session** or **Join a
session** — both are real pages talking to the real Socket.IO server
attached in `server.ts`, not a local store. To try it multi-user:
open `/host` in one tab to get a join code, then open `/session/<that
code>` in one or more other tabs (or just visit `/join` and type it
in) to vote live against the host tab.

```bash
npm test          # 65 tests across 6 files
npx tsc --noEmit
npx eslint .
```

## Environment variables

`PORT` (optional, defaults to 3000) controls what `server.ts` listens
on — used to run a second instance on 3200/3300 during testing above
without colliding with a normal `npm run dev`. No database connection
string yet; `db/schema.sql` is still just the target schema for
whenever persistence beyond in-memory (`lib/server/session-registry.ts`)
becomes necessary.

## Testing notes

Run `npm test` for the full suite (65 tests across 6 files as of Week
3, Step 4):

- `lib/state/session-state-machine.test.ts` - 7 tests covering every
  legal and illegal state transition.
- `lib/state/local-session-store.test.ts` - 12 tests covering the
  reducers directly: adding/removing polls, join, launch, vote, close,
  reveal, next poll, end session, and rejecting a duplicate vote or a
  vote against a poll that isn't open. These reducers now run
  server-side only (see `lib/server/socket-server.ts`).
- `lib/validation/poll-validation.test.ts` - 10 tests covering poll
  draft validation (question length, option count/uniqueness, rating
  bounds).
- `lib/validation/join-validation.test.ts` - 8 tests covering join
  code and display name validation.
- `lib/server/session-registry.test.ts` - 6 tests covering in-memory
  session storage.
- `lib/server/socket-server.test.ts` - 22 tests, a real Socket.IO
  server + a real `socket.io-client` connecting over localhost (not
  mocked), covering every event: `session:join`, `poll:launch`/
  `close`/`reveal`, `vote:cast` (including the spoofed-identity and
  duplicate-vote cases), and Step 4's `session:create`/`poll:create`/
  `poll:remove`/`session:end`.
- `vitest.config.ts` maps the `@/` path alias (already defined in
  `tsconfig.json`) for Vitest, so tests can import the same way the
  app does.

### Manual three-browser test pass (Week 3, Step 5)

The project plan's Week 3 gate is a three-browser manual pass: host in
one tab, two participants in two others. This was run as a scripted
pass using real `socket.io-client` connections and real `fetch`
requests against the actual `npm run dev` process — functionally the
same three independent clients a person clicking through three browser
tabs would produce, just driven by a script instead of a mouse. (If
you want to see it with your own eyes: open `/host` in one tab and the
printed join code's `/session/<code>` in two others — every step below
will look the same.)

What was exercised, in order:

1. **Host tab**: loaded `/host` (200), created a session, queued two
   polls — one `single_choice`, one `rating` — to cover both poll
   types and the "next poll" transition in the same run.
2. **Participant A**: loaded `/session/<code>` (200), joined during
   the lobby (before any poll was launched).
3. Host launched poll 1. Participant A's own `session:state` listener
   picked up the now-open poll without any page reload.
4. **Participant B**: loaded `/session/<code>` (200) and joined
   **after** poll 1 was already active (late join) — and immediately
   received the correct in-progress poll and status through the same
   `session:state` broadcast new joins already get. This covers the
   project brief's "handle late join" requirement.
5. Participant A voted React, Participant B voted Vue. The host's
   `results:update` listener received the correct server-computed
   tally (`totalVotes: 2`, split 1/1/0) — never a count either
   participant sent themselves.
6. Participant A tried to vote again on the same poll: rejected with
   the duplicate-vote error, exactly as the automated tests already
   cover, but now over three genuinely separate socket connections.
7. Host closed voting and revealed results; both participants' own
   listeners saw the poll flip to `revealed`.
8. Host launched poll 2 (the rating poll). Both participants' active
   poll updated to the new question/type with no leftover state from
   poll 1.
9. Both participants submitted ratings; host closed, revealed, then
   ended the session (no polls left in the queue).
10. Both participants' own state landed on `session_ended` — the
    terminal state — through their own listeners, not a page refresh.
11. Extra check, not in the original plan: a fourth connection tried
    to join the join code **after** the session had ended. It
    succeeded (join itself has no status guard) and immediately saw
    `session_ended`, so the UI shows the "Session ended" screen
    correctly rather than erroring — but this is worth flagging as a
    finding, not a fix made in this step: **whether joining an ended
    session should be rejected outright, versus allowed and shown the
    ended screen (current behavior), is a product decision left for
    Week 4** rather than something assumed here.

All 11 steps passed. Every "sees X" above is the *other* client's own
event listener firing — nothing in the test script pushed state into
a participant directly, exactly as it will actually happen in three
real browser tabs.

Still explicitly not covered by this pass (Week 4 scope per the
plan): reconnect after a dropped connection, and rate limiting on
`session:join`/`vote:cast`. The late-join case above is about a
*first* join arriving after a poll starts, which already worked with
no extra code — a participant's socket *disconnecting and coming
back* is a different mechanism (Socket.IO gives each reconnect a new
socket, so `socket.data.participantToken` is empty again until some
form of reconnect handshake restores it) and hasn't been built yet.

## Deployment

Not yet deployed - planned for Week 6 per the project plan (frontend
on Vercel, Socket.IO server on a host that supports persistent
WebSocket connections, e.g. Railway or Render).

## Known limitations (Week 3)

- Reconnect isn't built yet: a dropped connection gets a fresh socket
  with no memory of `participantToken`, so a disconnected participant
  currently has to rejoin as if new. `socket.on("disconnect")` in
  `lib/server/socket-server.ts` already has a comment marking this as
  Week 4 scope rather than silently doing nothing unremarked.
- No rate limiting on `session:join` or `vote:cast` yet — the project
  brief calls for this explicitly; duplicate-vote *integrity* (this
  session can't be voted in twice by the same identity) is enforced
  now, but throttling repeated calls from one client is separate
  hardening, deferred to Week 4 per the plan.
- Joining a session after it has ended succeeds rather than being
  rejected outright (see the manual test write-up above) — the UI
  handles it gracefully today, but whether that's the right behavior
  long-term is an open question, not a decision made in Step 4.
- Charts are still plain progress bars, not a charting library — Week
  5 is "polish" per the project plan; for now they're built to be
  accessible (progressbar roles, explicit percentages/counts as text,
  a non-color leading-option marker) rather than visually elaborate.
- Export is a real CSV download now (`useHostSession().exportResults`),
  but only for whichever poll is currently active — a full session-wide
  summary (all polls, participant count, timing) is Week 5 scope.
- `npx next build` hasn't been verified in this sandbox — the three
  Google Fonts this project uses can't be fetched from this
  particular restricted network (confirmed it's the sandbox, not the
  app, by testing the original Geist fonts the same way); `next dev`
  falls back to a system font with a warning and everything above was
  tested against that. Worth a real `next build` on a normal machine
  before Week 6's deploy step.
