/* Clay-style scene decorations, coloured from the Buzz Crew logo palette. */

export function Cloud({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 64" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="bz-cloud" cx="40%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#f7f1ea" />
          <stop offset="100%" stopColor="#e6dbe9" />
        </radialGradient>
      </defs>
      <g fill="url(#bz-cloud)">
        <circle cx="34" cy="38" r="20" />
        <circle cx="60" cy="27" r="25" />
        <circle cx="88" cy="38" r="19" />
        <rect x="14" y="34" width="92" height="26" rx="13" />
      </g>
    </svg>
  );
}

export function Heart({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 28" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="bz-heart" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#e4b6db" />
          <stop offset="55%" stopColor="#b8709f" />
          <stop offset="100%" stopColor="#6b3f98" />
        </radialGradient>
      </defs>
      <path
        fill="url(#bz-heart)"
        d="M16 27C6 20 1 14.5 1 8.8 1 4.4 4.4 1 8.6 1c3 0 5.6 1.7 7.4 4.3C17.8 2.7 20.4 1 23.4 1 27.6 1 31 4.4 31 8.8 31 14.5 26 20 16 27z"
      />
      <ellipse cx="9" cy="7" rx="3.5" ry="2.2" fill="#fff" opacity="0.55" transform="rotate(-30 9 7)" />
    </svg>
  );
}

/** Three little gold "sparkle" strokes beside the title. */
export function Sparks({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 22 30"
      className="h-7 w-5 shrink-0"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden="true"
    >
      <g stroke="#e8c23c" strokeWidth="3.6" strokeLinecap="round">
        <line x1="4" y1="4" x2="12" y2="9" />
        <line x1="3" y1="15" x2="13" y2="15" />
        <line x1="4" y1="26" x2="12" y2="21" />
      </g>
    </svg>
  );
}

export function Plant({ className = "" }: { className?: string }) {
  const leaves = [
    { x: 58, y: 190, r: -55 },
    { x: 108, y: 168, r: 50 },
    { x: 50, y: 138, r: -50 },
    { x: 112, y: 116, r: 48 },
    { x: 58, y: 88, r: -45 },
    { x: 110, y: 66, r: 40 },
    { x: 84, y: 30, r: 5 },
  ];
  return (
    <svg viewBox="0 0 170 330" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="bz-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a7c48a" />
          <stop offset="100%" stopColor="#6f9156" />
        </linearGradient>
        <radialGradient id="bz-pot-tan" cx="35%" cy="25%" r="90%">
          <stop offset="0%" stopColor="#f6dcaa" />
          <stop offset="60%" stopColor="#e1b878" />
          <stop offset="100%" stopColor="#c49455" />
        </radialGradient>
      </defs>
      <path d="M86 250 C 80 190, 92 120, 84 30" stroke="#6f9156" strokeWidth="6" fill="none" strokeLinecap="round" />
      {leaves.map((l, i) => (
        <g key={i} transform={`translate(${l.x} ${l.y}) rotate(${l.r})`}>
          <ellipse rx="20" ry="36" fill="url(#bz-leaf)" />
          <path d="M0 -30 L0 30" stroke="#5c7d45" strokeWidth="2" opacity="0.5" />
        </g>
      ))}
      <path d="M22 236 h126 a8 8 0 0 1 8 9 l-12 70 a16 16 0 0 1 -16 14 h-86 a16 16 0 0 1 -16 -14 l-12 -70 a8 8 0 0 1 8 -9z" fill="url(#bz-pot-tan)" />
      <rect x="16" y="230" width="138" height="20" rx="10" fill="#e9c58a" />
    </svg>
  );
}

export function Flower({ className = "" }: { className?: string }) {
  const petals = [0, 72, 144, 216, 288];
  return (
    <svg viewBox="0 0 130 230" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="bz-petal" cx="40%" cy="35%" r="80%">
          <stop offset="0%" stopColor="#f2d6ec" />
          <stop offset="70%" stopColor="#d1a0c8" />
          <stop offset="100%" stopColor="#8c62b3" />
        </radialGradient>
        <radialGradient id="bz-pot-teal" cx="35%" cy="25%" r="90%">
          <stop offset="0%" stopColor="#a6dbe2" />
          <stop offset="60%" stopColor="#3f97ab" />
          <stop offset="100%" stopColor="#3f8996" />
        </radialGradient>
        <radialGradient id="bz-center" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fbeaa0" />
          <stop offset="100%" stopColor="#e2b93a" />
        </radialGradient>
      </defs>
      <path d="M65 160 C 62 130, 68 100, 65 62" stroke="#6f9156" strokeWidth="5" fill="none" strokeLinecap="round" />
      <ellipse cx="40" cy="128" rx="24" ry="11" fill="#86a86a" transform="rotate(25 40 128)" />
      <ellipse cx="90" cy="122" rx="24" ry="11" fill="#86a86a" transform="rotate(-25 90 122)" />
      {petals.map((a) => (
        <circle
          key={a}
          cx={65 + 22 * Math.sin((a * Math.PI) / 180)}
          cy={52 - 22 * Math.cos((a * Math.PI) / 180)}
          r="19"
          fill="url(#bz-petal)"
        />
      ))}
      <circle cx="65" cy="52" r="13" fill="url(#bz-center)" />
      <path d="M18 158 h94 a7 7 0 0 1 7 8 l-9 52 a14 14 0 0 1 -14 12 h-62 a14 14 0 0 1 -14 -12 l-9 -52 a7 7 0 0 1 7 -8z" fill="url(#bz-pot-teal)" />
      <rect x="12" y="152" width="106" height="18" rx="9" fill="#7cc3cd" />
    </svg>
  );
}

/* ---------- small UI icons ---------- */

export function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="8" r="4.2" />
      <path d="M4 20.5c0-4.1 3.6-6.8 8-6.8s8 2.7 8 6.8c0 .6-.4.9-1 .9H5c-.6 0-1-.3-1-.9z" />
    </svg>
  );
}

export function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M4 5h16a2 2 0 0 1 2 2v.4l-10 6.2L2 7.4V7a2 2 0 0 1 2-2zm-2 4.7 9.5 5.9a1 1 0 0 0 1 0L22 9.7V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9.7z" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M7 10V8a5 5 0 0 1 10 0v2h.5A2.5 2.5 0 0 1 20 12.5v6A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-6A2.5 2.5 0 0 1 6.5 10H7zm2.2 0h5.6V8a2.8 2.8 0 0 0-5.6 0v2zM12 13.5a1.6 1.6 0 0 0-.9 2.9V18a.9.9 0 0 0 1.8 0v-1.6a1.6 1.6 0 0 0-.9-2.9z" />
    </svg>
  );
}

export function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M4 4l16 16" />}
    </svg>
  );
}

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-7 w-7" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export function AppleIcon() {
  return (
    <svg viewBox="0 0 384 512" className="h-7 w-7" fill="#111" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

export function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path fill="#fff" d="M15.1 12.5h-2.4V20H9.6v-7.5H8.1V9.9h1.5V8.1c0-1.3.6-3.3 3.3-3.3h2.4v2.7h-1.8c-.3 0-.7.1-.7.8v1.6h2.5l-.2 2.6z" />
    </svg>
  );
}
