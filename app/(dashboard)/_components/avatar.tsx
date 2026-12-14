/* Clay-style illustrated avatars, a stand-in for the 3D characters in the
   reference designs. Fully vector, so no image assets are needed. */

export type Hair = "short" | "long" | "bun" | "cap" | "curly" | "bald";

export type Person = {
  name: string;
  role?: string;
  skin: string;
  hair: Hair;
  hairColor: string;
  shirt: string;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount);
  const g = clamp(((n >> 8) & 0xff) + amount);
  const b = clamp((n & 0xff) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function HairShape({ hair, fill }: { hair: Hair; fill: string }) {
  const top = (
    <path d="M33 52c-3-20 10-30 27-30s31 9 27 30c-5-10-14-15-27-15S38 42 33 52z" fill={fill} />
  );
  switch (hair) {
    case "short":
      return top;
    case "long":
      return (
        <>
          <path d="M32 50c-5 18-3 34 6 40l4-34z" fill={fill} />
          <path d="M88 50c5 18 3 34-6 40l-4-34z" fill={fill} />
          {top}
        </>
      );
    case "bun":
      return (
        <>
          <circle cx="60" cy="19" r="10" fill={fill} />
          {top}
        </>
      );
    case "curly":
      return (
        <g fill={fill}>
          {[
            [38, 40, 9],
            [48, 30, 10],
            [61, 26, 11],
            [74, 30, 10],
            [83, 40, 9],
            [36, 50, 6],
            [85, 50, 6],
          ].map(([cx, cy, r]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
          ))}
        </g>
      );
    case "cap":
      return (
        <>
          <path d="M33 47c0-18 12-26 27-26s27 8 27 26z" fill={fill} />
          <path d="M60 43h34a5 5 0 0 1 0 10H60z" fill={shade(fill, -25)} />
        </>
      );
    case "bald":
      return null;
  }
}

/** Full illustrated avatar (head and shoulders). */
export function Avatar({ person, className = "h-24 w-24", crown = false }: { person: Person; className?: string; crown?: boolean }) {
  const id = slug(person.name);
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={person.name}>
      <defs>
        <radialGradient id={`skin-${id}`} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor={shade(person.skin, 18)} />
          <stop offset="100%" stopColor={shade(person.skin, -18)} />
        </radialGradient>
        <linearGradient id={`shirt-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={shade(person.shirt, 22)} />
          <stop offset="100%" stopColor={shade(person.shirt, -22)} />
        </linearGradient>
      </defs>
      <path d="M16 120c2-26 21-38 44-38s42 12 44 38z" fill={`url(#shirt-${id})`} />
      <path d="M50 82c4 7 16 7 20 0" fill="none" stroke={shade(person.shirt, -40)} strokeWidth="3" strokeLinecap="round" />
      <rect x="52" y="70" width="16" height="14" rx="6" fill={shade(person.skin, -28)} />
      <circle cx="35" cy="56" r="6" fill={shade(person.skin, -10)} />
      <circle cx="85" cy="56" r="6" fill={shade(person.skin, -10)} />
      <circle cx="60" cy="53" r="26" fill={`url(#skin-${id})`} />
      <HairShape hair={person.hair} fill={person.hairColor} />
      <ellipse cx="50" cy="56" rx="2.8" ry="3.6" fill="#1b1d45" />
      <ellipse cx="70" cy="56" rx="2.8" ry="3.6" fill="#1b1d45" />
      <circle cx="51" cy="54.8" r="1" fill="#fff" />
      <circle cx="71" cy="54.8" r="1" fill="#fff" />
      <ellipse cx="44" cy="64" rx="4.5" ry="2.6" fill="#f08a8a" opacity="0.45" />
      <ellipse cx="76" cy="64" rx="4.5" ry="2.6" fill="#f08a8a" opacity="0.45" />
      <path d="M53 65q7 6 14 0" fill="none" stroke="#7a3b3b" strokeWidth="2.4" strokeLinecap="round" />
      {crown && (
        <path
          d="M42 26l6-14 8 9 4-12 4 12 8-9 6 14z"
          fill="#e5bd2e"
          stroke="#c99a1e"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/** Round avatar chip for lists and tables. */
export function AvatarChip({ person, size = "h-8 w-8", ring = "ring-2 ring-white" }: { person: Person; size?: string; ring?: string }) {
  return (
    <span className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#efe6f7] ${size} ${ring}`}>
      <Avatar person={person} className="mt-[18%] h-[120%] w-[120%]" />
    </span>
  );
}
