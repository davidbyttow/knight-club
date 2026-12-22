-- Only the current player can acknowledge their turn through the signed-in API.
-- Each move advances the ply, so an old acknowledgement cannot mute a later turn.
alter table knight_club.matches add column seen_ply integer;
