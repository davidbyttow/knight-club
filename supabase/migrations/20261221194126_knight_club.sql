-- Private server-only data. No Data API grants or chess clients with DB credentials.
create schema knight_club;
revoke all on schema knight_club from public;
create table knight_club.matches (
  id uuid primary key,
  game jsonb not null check (game->>'id' = id::text),
  status text generated always as (game->>'status') stored,
  ended bigint generated always as ((game->>'ended')::bigint) stored
);
create index matches_by_status on knight_club.matches(status, ended desc);

create table knight_club.devices (
  endpoint text primary key,
  player text not null,
  subscription jsonb not null,
  updated timestamptz not null default now()
);
create table knight_club.attempts (
  bucket text primary key,
  tries int not null,
  expires timestamptz not null
);

-- Create a separate login for the app. Set a random password outside the migration.
create role knight_club_app login;
grant usage on schema knight_club to knight_club_app;
grant select, insert, update, delete on all tables in schema knight_club to knight_club_app;
alter table knight_club.matches enable row level security;
alter table knight_club.devices enable row level security;
alter table knight_club.attempts enable row level security;
create policy server_only on knight_club.matches for all to knight_club_app using (true) with check (true);
create policy server_only on knight_club.devices for all to knight_club_app using (true) with check (true);
create policy server_only on knight_club.attempts for all to knight_club_app using (true) with check (true);
