-- Devnexes PulseLive — core schema
-- Mirrors lib/types/session.ts and lib/types/poll.ts exactly.
-- Run this as your first migration.

create extension if not exists "pgcrypto";

create table sessions (
  id uuid primary key default gen_random_uuid(),
  join_code varchar(8) unique not null,
  host_id uuid not null,
  status varchar(20) not null default 'lobby'
    check (status in ('lobby','poll_active','poll_closed','results_revealed','session_ended')),
  current_poll_id uuid,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create table polls (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  type varchar(20) not null check (type in ('single_choice','multiple_choice','rating')),
  question text not null,
  status varchar(20) not null default 'draft'
    check (status in ('draft','open','closed','revealed')),
  order_index int not null,
  rating_min int,
  rating_max int
);

create table poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references polls(id) on delete cascade,
  label text not null,
  order_index int not null
);

create table participants (
  token uuid primary key,
  session_id uuid not null references sessions(id) on delete cascade,
  display_name text,
  joined_at timestamptz not null default now()
);

create table votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references polls(id) on delete cascade,
  option_id uuid references poll_options(id) on delete cascade,
  rating_value int,
  participant_token uuid not null,
  created_at timestamptz not null default now(),
  -- one vote row per (poll, participant, option) — multiple_choice allows
  -- several rows per participant, single_choice/rating enforce exactly one
  -- via application logic, not this constraint alone.
  unique (poll_id, participant_token, option_id)
);

-- Fast lookups the app will do constantly:
create index idx_sessions_join_code on sessions(join_code);
create index idx_polls_session on polls(session_id, order_index);
create index idx_votes_poll on votes(poll_id);
create index idx_participants_session on participants(session_id);
