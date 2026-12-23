import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Res } from '@nestjs/common';
import { all, run } from './db';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const site = () => (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const page = (title: string, path: string, main: string, head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · VANTAGE NEWS</title>
<link rel="canonical" href="${esc(site() + path)}"><meta property="og:title" content="${esc(title)}">${head}
<style>body{font:18px/1.65 Georgia,serif;color:#111827;max-width:680px;margin:0 auto;padding:16px}header{border-bottom:3px solid #111827;font-weight:800}a{color:inherit}h1{line-height:1.2}.text{white-space:pre-wrap}</style></head>
<body><header><a href="/news">VANTAGE NEWS</a></header><main>${main}</main></body></html>`;

@Controller('news')
export class NewsController {
  @Get()
  async list(@Res() res: any) {
    const rows = await all(`SELECT id, headline, desk FROM articles WHERE status = 'PUBLISHED' ORDER BY id DESC LIMIT 30`);
    res.type('html').send(page('Latest', '/news', rows.map((a) => `<p><small>${esc(a.desk)}</small><br><a data-id="${a.id}" href="/news/${a.id}">${esc(a.headline)}</a></p>`).join('') +
      `<script>document.addEventListener('click',e=>{const a=e.target.closest('a[data-id]');if(a)navigator.sendBeacon('/api/v1/track/'+a.dataset.id,new Blob(['{"kind":"click"}'],{type:'application/json'}))})</script>`));
  }

  @Get(':id')
  async article(@Param('id', ParseIntPipe) id: number, @Res() res: any) {
    const [a] = await all(`SELECT a.headline, a.body, u.full_name author FROM articles a JOIN users u ON u.id = a.author_id WHERE a.id = ? AND a.status = 'PUBLISHED'`, [id]);
    if (!a) throw new NotFoundException();
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.headline, author: { '@type': 'Person', name: a.author } }).replace(/</g, '\\u003c');
    // Counts visible time and deepest scroll; sent once, when the reader first leaves or hides the page.
    const track = `<script>const send=b=>navigator.sendBeacon('/api/v1/track/${id}',new Blob([JSON.stringify(b)],{type:'application/json'}));
send({kind:'view'});let seconds=0,depth=0,sent=false;
const scan=()=>{depth=Math.max(depth,Math.min(100,Math.round((scrollY+innerHeight)/document.documentElement.scrollHeight*100)))};addEventListener('scroll',scan);scan();
setInterval(()=>{if(!document.hidden&&seconds<1800)seconds++},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!sent){sent=true;send({kind:'read',seconds,depth})}})</script>`;
    res.type('html').send(page(a.headline, `/news/${id}`, `<article><h1>${esc(a.headline)}</h1><p><small>By ${esc(a.author)}</small></p><div class="text">${esc(a.body ?? '')}</div></article>${track}`, `<script type="application/ld+json">${ld}</script>`));
  }
}

// Anonymous on purpose: no cookies or IP addresses are stored.
@Controller('api/v1/track')
export class TrackController {
  @Post(':id') @HttpCode(204)
  async track(@Param('id', ParseIntPipe) id: number, @Body() b: any) {
    const int = (v: unknown, max: number) => {
      if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > max) throw new BadRequestException();
      return v;
    };
    if (!['view', 'click', 'read'].includes(b?.kind)) throw new BadRequestException();
    const read = b.kind === 'read';
    const r = await run(`INSERT INTO article_events (article_id, kind, seconds, depth) SELECT id, ?, ?, ? FROM articles WHERE id = ? AND status = 'PUBLISHED'`,
      [b.kind, read ? int(b.seconds, 1800) : null, read ? int(b.depth, 100) : null, id]);
    if (!r.affectedRows) throw new NotFoundException();
  }
}
