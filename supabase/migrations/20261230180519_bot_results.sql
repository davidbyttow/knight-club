-- Completed bot practice is distinct from the ranked multiplayer match log.
create table knight_club.bot_results (
  player text not null,
  id uuid not null,
  result jsonb not null check (result->>'me' = player and result->>'id' = id::text),
  primary key (player, id)
);
alter table knight_club.bot_results enable row level security;
grant select, insert on knight_club.bot_results to knight_club_app;
create policy server_only on knight_club.bot_results for all to knight_club_app
  using (true) with check (true);
