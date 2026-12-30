import type { Player } from "./chess";

export const avatarColors = {
  Fox: "#f2cd89",
  Bear: "#9cd0bd",
  Owl: "#bcbdf9",
  Raccoon: "#a3d6f4",
  Tiger: "#f6b7a3",
  Knight: "#86afd2",
  Crown: "#9266ad",
  Rook: "#88d7cb",
  Pawn: "#efa477",
  Clock: "#ffcf84",
  Robot: "#9ad8ed",
  Astronaut: "#51679b",
  Rocket: "#554f91",
  Alien: "#6468a5",
  Saturn: "#363a69",
  Ninja: "#f59881",
  Ghost: "#9b8acd",
  Flame: "#6b405a",
  Sunshine: "#8cd9eb",
  Pirate: "#82bfc6",
  Cactus: "#ffd78c",
  Mushroom: "#acdca8",
  Penguin: "#a4c6f5",
  Octopus: "#9fe0db",
  Pizza: "#ec9192",
} as const;

export type AvatarId = keyof typeof avatarColors;
export type AvatarCommand = { action: "avatar"; avatar: AvatarId };
export const avatarIds = Object.keys(avatarColors) as AvatarId[];
export function isAvatar(id: unknown): id is AvatarId {
  return typeof id === "string" && Object.hasOwn(avatarColors, id);
}

const defaults: Record<Player, AvatarId> = {
  David: "Fox",
  Carlos: "Bear",
  Jason: "Owl",
  Brian: "Raccoon",
  Keagan: "Tiger",
};
export function avatarFor(name: Player, avatars?: Partial<Record<Player, AvatarId>>) {
  const id = avatars?.[name];
  return isAvatar(id) ? id : defaults[name];
}
