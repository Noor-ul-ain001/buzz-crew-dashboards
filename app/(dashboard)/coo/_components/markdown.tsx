import { Fragment } from "react";

/**
 * A small markdown renderer for assistant answers: paragraphs, headings,
 * bullet and numbered lists, tables, **bold**, _italic_ and `code`.
 * It builds React elements only (no HTML injection).
 */

function inline(text: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|_[^_\s][^_]*_|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${key}-${i++}`;
    if (tok.startsWith("**")) out.push(<b key={k} className="font-extrabold text-[var(--bz-violet)]">{tok.slice(2, -2)}</b>);
    else if (tok.startsWith("`")) out.push(<code key={k} className="rounded bg-white/70 px-1 text-[0.92em]">{tok.slice(1, -1)}</code>);
    else out.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    // table
    if (line.trim().startsWith("|") && lines[i + 1]?.match(/^\s*\|?\s*:?-{2,}/)) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      const key = `t${k++}`;
      blocks.push(
        <div key={key} className="my-2 overflow-x-auto rounded-xl bg-white/70">
          <table className="w-full text-left text-[0.74rem]">
            <thead>
              <tr className="text-black/50">
                {head.map((h, j) => (
                  <th key={j} className="px-2.5 py-1.5 font-extrabold">
                    {inline(h, `${key}h${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-t border-black/[0.06]">
                  {r.map((c, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 font-bold">
                      {inline(c, `${key}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    // lists
    const bullet = /^\s*[-*•]\s+/;
    const numbered = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const re = ordered ? numbered : bullet;
      const items: string[] = [];
      while (i < lines.length && re.test(lines[i])) items.push(lines[i++].replace(re, ""));
      const key = `l${k++}`;
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={key} className={`my-1.5 space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, `${key}-${j}`)}</li>
          ))}
        </List>,
      );
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      blocks.push(
        <p key={`h${k++}`} className="mt-2 text-[0.85rem] font-extrabold">
          {inline(h[2], `h${k}`)}
        </p>,
      );
      i++;
      continue;
    }
    // paragraph: consecutive plain lines
    const para: string[] = [lines[i++]]; // always consume one line, so the loop advances
    while (i < lines.length && lines[i].trim() && !bullet.test(lines[i]) && !numbered.test(lines[i]) && !lines[i].trim().startsWith("|") && !/^#{1,4}\s/.test(lines[i])) para.push(lines[i++]);
    const key = `p${k++}`;
    blocks.push(
      <p key={key} className="my-1">
        {para.map((p, j) => (
          <Fragment key={j}>
            {j > 0 ? <br /> : null}
            {inline(p, `${key}-${j}`)}
          </Fragment>
        ))}
      </p>,
    );
  }
  return <div className="min-w-0">{blocks}</div>;
}
