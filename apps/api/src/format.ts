// Article formatting. Text is escaped first, so only the tags produced here can reach the page.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const inline = (s: string) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener">$1</a>');

export function render(body: string): string {
  return body.replace(/\r\n/g, '\n').split(/\n{2,}/).map((block) => {
    const b = block.trim();
    if (!b) return '';
    const photo = /^!\[([^\]]*)\]\(([\w-]+\.jpg)\)$/.exec(b);
    if (photo) return `<figure><img src="/img/${photo[2]}" alt="${esc(photo[1])}">${photo[1] ? `<figcaption>${esc(photo[1])}</figcaption>` : ''}</figure>`;
    if (b.startsWith('## ')) return `<h2>${inline(b.slice(3))}</h2>`;
    const lines = b.split('\n');
    if (lines.every((l) => l.startsWith('> '))) return `<blockquote>${lines.map((l) => inline(l.slice(2))).join('<br>')}</blockquote>`;
    if (lines.every((l) => l.startsWith('- '))) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    if (lines.every((l) => /^\d+\. /.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('\n');
}

// Plain text for summaries and search descriptions.
export const plain = (body: string) => body
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/^(##|>|-) /gm, '')
  .replace(/\*/g, '')
  .replace(/^\d+\. /gm, '')
  .replace(/\s+/g, ' ')
  .trim();
