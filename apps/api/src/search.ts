import { all } from './db';

// Typo-tolerant search over words used in headlines and topics. Suits a few thousand stories.
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
function distance(a: string, b: string) {
  let row = [...Array(b.length + 1).keys()];
  let before: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // Two swapped letters count as one mistake.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length];
}
const titles = () => all(`SELECT id, headline FROM articles WHERE status = 'PUBLISHED' ORDER BY reviewed_at DESC LIMIT 3000`);

// Each typed word becomes itself plus close spellings.
export async function expand(q: string) {
  const vocabulary = new Set((await titles()).flatMap((t) => words(t.headline)));
  return words(q).slice(0, 6).map((term) => {
    const slack = term.length >= 7 ? 2 : term.length >= 4 ? 1 : 0;
    const close = slack ? [...vocabulary].filter((w) => w.length > 2 && distance(term, w) <= slack).slice(0, 5) : [];
    return [...new Set([term, ...close])];
  });
}

export async function suggest(q: string) {
  if (q.trim().length < 2) return [];
  const terms = await expand(q);
  return (await titles()).filter((t) => terms.every((v) => v.some((w) => t.headline.toLowerCase().includes(w)))).slice(0, 8);
}
