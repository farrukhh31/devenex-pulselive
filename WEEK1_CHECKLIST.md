# Week 1 checklist

Maps to the plan's Week 1 quality gates: state model approved, event
contract documented, repository ready.

## Repository
- [x] Next.js + TypeScript scaffold
- [x] Clean folder structure (`app/`, `components/`, `lib/types/`,
      `lib/state/`, `db/`)
- [ ] Push to GitHub as `Devnexes-PulseLive`
- [ ] Confirm `npm install && npm test` passes on a clean clone

## State model
- [x] `lib/types/session.ts` - session status enum + transition table
- [x] `lib/state/session-state-machine.ts` - pure transition logic
- [x] `lib/state/session-state-machine.test.ts` - 7 passing tests
- [ ] Decide: can a host jump between polls out of order, or strictly
      sequential? Affects whether `orderIndex` needs its own guard
      later, on top of the status transitions.

## Data model
- [x] `lib/types/poll.ts` - poll, option, vote, results types
- [x] `db/schema.sql` - matching PostgreSQL schema with the
      duplicate-vote unique constraint
- [ ] Decide: does `Vote` need `sessionId` directly, or is `pollId`
      always sufficient? Affects indexing later.

## Event contract
- [x] `lib/types/events.ts` - every client<->server socket event
- [ ] Walk the poll lifecycle by hand once more: join -> launch ->
      vote -> close -> reveal -> next poll. Confirm every step has an
      event before Week 3.

## Wireframes
- [x] Promoted straight to working components instead of static
      images: `components/HostDashboard.tsx`, `JoinSession.tsx`,
      `ParticipantPoll.tsx`
- [x] `app/page.tsx` - live demo page you can actually click through
      (`npm run dev`, switch between the three screens)

## End of day
- [ ] Push everything, including this checklist
- [ ] Write the weekly progress note: state model + event contract +
      data model done, three screens built against mock data, DB
      schema ready; nothing blocking; next-week tasks = Week 2 (wire
      these screens to local/session state, no sockets yet)
