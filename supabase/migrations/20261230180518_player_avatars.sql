-- The signed-in API chooses the player from the session and validates the icon.
create table knight_club.avatars (
  player text primary key,
  avatar text not null check (char_length(avatar) between 1 and 32)
);
alter table knight_club.avatars enable row level security;
grant select, insert, update on knight_club.avatars to knight_club_app;
create policy server_only on knight_club.avatars for all to knight_club_app
  using (true) with check (true);
