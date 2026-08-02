# Week 2 checklist

Maps to the plan's Week 2 quality gates: static flow complete,
validation works, responsive baseline.

## Core interfaces
- [x] `components/CreatePoll.tsx` - host poll-creation form (single
      choice, multiple choice, rating), self-validating
- [x] `components/HostSetup.tsx` - join code display, poll queue
      (add/remove, ordered), launch control
- [x] `components/JoinSession.tsx` - updated with local validation
      (join code format, display name length) and accessible error
      messaging (`role="alert"`, `aria-describedby`)
- [x] `app/page.tsx` - rewritten from a static mock switcher into a
      real local flow: create polls -> share code -> join -> vote ->
      close -> reveal -> next poll -> end session

## Validation
- [x] `lib/validation/poll-validation.ts` - question length, option
      count/uniqueness/length, rating bounds
- [x] `lib/validation/poll-validation.test.ts` - 10 tests
- [x] `lib/validation/join-validation.ts` - join code format,
      display name length
- [x] `lib/validation/join-validation.test.ts` - 8 tests

## Local session flow
- [x] `lib/state/local-session-store.ts` - pure reducer-style
      functions (`addPoll`, `launchPoll`, `castVote`, `closeVoting`,
      `revealResults`, `launchNextPoll`, `endSession`, ...) built on
      the Week 1 state machine and types, so Week 3's socket handlers
      can call the same functions instead of new logic
- [x] `lib/state/local-session-store.test.ts` - 12 tests: full happy
      path, duplicate-vote rejection, voting on a non-open poll,
      invalid transitions, queue re-indexing after removal, idempotent
      re-join
- [x] `vitest.config.ts` added - the `@/` alias was defined in
      `tsconfig.json` but not wired up for Vitest, so Week 1's own
      state-machine test was silently failing to resolve; fixed so all
      4 test files actually run

## Accessible chart placeholders
- [x] Result bars use `role="progressbar"` with `aria-valuenow` /
      `aria-valuemin` / `aria-valuemax` and a full text label
- [x] Every bar shows its percentage and vote count as text, and the
      leading option gets a non-color marker (▲ + `sr-only` "(leading)")
      so results never depend on color alone
- [x] Voting controls use `role="radio"` / `role="checkbox"` with
      `aria-checked` to match single- vs multiple-choice semantics

## Quality gate check
- [x] `npm test` - 37/37 passing
- [x] `npx tsc --noEmit` - clean
- [x] `npx eslint .` - clean (aside from 2 pre-existing warnings in
      `lib/types/events.ts` for types only used by Week 3's socket
      wiring)
- [ ] `npm run build` - blocked in this sandbox only because outbound
      access to `fonts.googleapis.com` is not allowed; not a code
      issue, re-verify on a normal machine/CI before merging
- [x] Responsive baseline: every screen uses the same `max-w-*
      mx-auto` card pattern as Week 1, so it already reflows down to
      phone widths; no new fixed-width elements were introduced

## End of day
- [ ] Push everything, including this checklist
- [ ] Write the weekly progress note: poll creation + join screens
      validated and wired to a full local session flow, accessible
      chart placeholders in place, 37 tests passing; nothing blocking;
      next-week tasks = Week 3 (replace the local store with real
      Socket.IO room join/launch/vote events, server-authoritative
      counts, three-browser test)
