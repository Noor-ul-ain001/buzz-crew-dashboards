import type { Hair, Person } from "../../_components/avatar";

type AvatarJson = { skin: string; hair: string; hairColor: string; shirt: string };

/** ERP employee → the illustrated avatar the design system draws. */
export function toPerson(name: string, avatar: AvatarJson | string, role?: string): Person {
  const a: AvatarJson = typeof avatar === "string" ? JSON.parse(avatar) : avatar;
  return { name, role, skin: a.skin, hair: a.hair as Hair, hairColor: a.hairColor, shirt: a.shirt };
}

export const pkr = (n: number) => (n >= 1_000_000 ? `PKR ${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `PKR ${Math.round(n / 1000)}K` : `PKR ${n}`);
export const pkrShort = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}K`);
export const signed = (n: number | null | undefined) => (n == null ? "n/a" : `${n > 0 ? "+" : ""}${n}%`);
export const initials = (s: string) =>
  s
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
