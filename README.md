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

## Feature list (Week 1 scope)

- [x] Session and poll data model
- [x] Session state machine (`lobby → poll_active → poll_closed → results_revealed → session_ended`)
- [x] Socket.IO event contract (client<->server payload shapes)
- [x] Host dashboard UI (live poll, vote bars, controls)
- [x] Participant join screen
- [x] Participant voting / waiting / results screen
- [x] PostgreSQL schema matching the data model
- [ ] Real-time socket wiring (Week 3)
- [ ] Duplicate-vote enforcement + reconnect handling (Week 4)
- [ ] Export to CSV/PDF (Week 5)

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
app/                     Next.js routes
  page.tsx                 live demo wiring all three screens with mock data
  layout.tsx
components/               presentational UI, no socket/fetch calls inside
  HostDashboard.tsx
  JoinSession.tsx
  ParticipantPoll.tsx
lib/
  types/                   shared TypeScript types - single source of truth
    session.ts               session state machine types
    poll.ts                  poll/option/vote/results types
    events.ts                Socket.IO event contract
  state/
    session-state-machine.ts   pure transition logic
    session-state-machine.test.ts
db/
  schema.sql               PostgreSQL schema matching lib/types exactly
```

## Setup instructions

```bash
npm install
npm run dev
```

Open http://localhost:3000 - the home page is a live demo switcher
between the join screen, host dashboard, and participant view, running
against mock data (no server required yet).

Run the state machine tests:

```bash
npm test
```

## Environment variables

None required yet for the Week 1 scope (mock data only). Once the
Socket.IO server and database are wired in (Week 3+), this section
will list `DATABASE_URL` and any socket server connection settings.

## Testing notes

- `lib/state/session-state-machine.test.ts` - 7 unit tests covering
  every legal and illegal state transition, run with `npm test`.
- Manual test checklist will be added in Week 3 once real-time
  behavior exists to test.

## Deployment

Not yet deployed - planned for Week 6 per the project plan (frontend
on Vercel, Socket.IO server on a host that supports persistent
WebSocket connections, e.g. Railway or Render).

## Known limitations (Week 1)

- All data shown is mocked; no server, sockets, or database are wired
  up yet - that's the Week 2/3 work.
- Duplicate-vote prevention is designed (see `db/schema.sql`'s unique
  constraint) but not yet enforced anywhere, since voting isn't wired
  to a server.
