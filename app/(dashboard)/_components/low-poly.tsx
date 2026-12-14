/**
 * Faceted triangle mesh in the logo's colours: mustard on the left,
 * teal and navy through the middle, purple on the right, like the brain mark.
 * Deterministic (seeded), so server and client render the same SVG.
 */
const bands = [
  ["#f1dc8a", "#e5bd2e", "#efd56e", "#c9a92a", "#f6e7a8"],
  ["#86c9d4", "#3f97ab", "#b7dfe5", "#24407a", "#5aa9b8"],
  ["#c8acdf", "#8c62b3", "#6b3f98", "#4b2f86", "#e6ddf5"],
];

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function LowPoly({
  cols = 9,
  rows = 4,
  seed = 7,
  className = "",
  dots = true,
}: {
  cols?: number;
  rows?: number;
  seed?: number;
  className?: string;
  dots?: boolean;
}) {
  const r = rand(seed);
  const w = 100 / cols;
  const h = 40 / rows;
  const pts: [number, number][][] = [];
  for (let y = 0; y <= rows; y++) {
    const row: [number, number][] = [];
    for (let x = 0; x <= cols; x++) {
      const edgeX = x === 0 || x === cols;
      const edgeY = y === 0 || y === rows;
      row.push([
        x * w + (edgeX ? 0 : (r() - 0.5) * w * 0.7),
        y * h + (edgeY ? 0 : (r() - 0.5) * h * 0.7),
      ]);
    }
    pts.push(row);
  }

  const tris: { d: string; fill: string; o: number }[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const a = pts[y][x], b = pts[y][x + 1], c = pts[y + 1][x], d = pts[y + 1][x + 1];
      const flip = r() > 0.5;
      const pair = flip ? [[a, b, d], [a, d, c]] : [[a, b, c], [b, d, c]];
      for (const t of pair) {
        const t01 = (x + 0.5) / cols + (r() - 0.5) * 0.25;
        const band = bands[Math.min(2, Math.max(0, Math.floor(t01 * 3)))];
        tris.push({
          d: `M${t.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("L")}Z`,
          fill: band[Math.floor(r() * band.length)],
          o: 0.75 + r() * 0.25,
        });
      }
    }
  }

  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className}>
      {tris.map((t, i) => (
        <path key={i} d={t.d} fill={t.fill} fillOpacity={t.o} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={0.15} />
      ))}
      {dots
        ? pts.flat().map((p, i) => (i % 3 === 0 ? <circle key={i} cx={p[0]} cy={p[1]} r={0.45} fill="#ffffff" /> : null))
        : null}
    </svg>
  );
}

/** Small faceted square used as a page mark next to page titles. */
export function PageMark({ seed = 3 }: { seed?: number }) {
  return (
    <span aria-hidden="true" className="bz-keep-light inline-block h-10 w-10 shrink-0 overflow-hidden rounded-[14px] shadow-sm ring-2 ring-white/70">
      <LowPoly className="h-full w-full" cols={3} rows={2} seed={seed} dots={false} />
    </span>
  );
}
