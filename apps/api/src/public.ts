import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import { all, run } from './db';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const site = () => (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const DESKS = ['Politics', 'Business', 'Metro', 'Investigations'];
// Tokens and masthead follow design screens 04 and 11.
const CSS = `:root{--ink:#111827;--red:#B4232D;--gold:#D6A84B;--line:#E5E7EB;--mut:#64748B}
*{box-sizing:border-box}body{margin:0;font:15px/1.6 Inter,system-ui,sans-serif;color:var(--ink);background:#fff}a{color:inherit;text-decoration:none}a:hover h2,a:hover h3{color:var(--red)}
.wrap{max-width:1232px;margin:auto;padding:0 16px}.top{background:var(--ink);color:#fff;font-size:12px}.top .wrap{display:flex;justify-content:space-between;gap:12px;padding-block:6px}.top b{color:var(--gold)}
h1,h2,h3,.logo{font-family:'Playfair Display',Georgia,serif;line-height:1.2}.logo{font-size:32px;font-weight:800;padding-block:18px;display:block}.logo span{color:var(--red)}
nav{border-block:1px solid var(--ink);border-bottom-width:2px}nav .wrap{display:flex;gap:40px;overflow-x:auto;padding-block:10px;font-size:12px;font-weight:700;text-transform:uppercase}nav .on,.kick{color:var(--red)}
.kick{font-size:12px;font-weight:700;text-transform:uppercase}main{padding-block:24px 48px}.cols{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:40px}
.lead h2{font-size:42px;margin:6px 0 12px}.dek{font:18px/1.6 'Source Serif 4',Georgia,serif;color:#475569;margin:0 0 10px}small{color:var(--mut)}
.rail h2{border-bottom:2px solid var(--ink);padding-bottom:8px;margin-top:0}.rail a{display:block;border-bottom:1px solid var(--line);padding:12px 0}.rail h3{margin:4px 0;font-size:17px}.rail i{font:700 22px 'Playfair Display',serif;color:var(--red);margin-right:10px}
article h1{font-size:40px;margin:8px 0 14px}.by{border-bottom:1px solid var(--line);padding-bottom:16px}.text{white-space:pre-wrap;font:18px/1.75 'Source Serif 4',Georgia,serif;max-width:640px}
img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block;margin-bottom:10px}.band{border-bottom:2px solid var(--ink);padding-bottom:8px;margin-top:40px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:30px}
#bar{position:fixed;top:0;left:0;height:3px;width:40%;background:var(--red);z-index:9;animation:go 1s infinite}@keyframes go{from{left:-40%}to{left:100%}}
@media(max-width:800px){.grid{grid-template-columns:1fr}.cols{grid-template-columns:1fr}.lead h2,article h1{font-size:30px}nav .wrap{gap:20px}}`;

const page = (title: string, path: string, main: string, desk = '', head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · VANTAGE NEWS</title>
<link rel="canonical" href="${esc(site() + path)}"><meta property="og:title" content="${esc(title)}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;700&family=Playfair+Display:wght@700;800&family=Source+Serif+4&display=swap"><style>${CSS}</style>${head}</head>
<body><div id="bar" role="progressbar" aria-label="Loading" hidden></div><script>addEventListener('click',e=>{const a=e.target.closest('a[href^="/"]');if(a&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.button===0)document.getElementById('bar').hidden=false});addEventListener('pageshow',()=>document.getElementById('bar').hidden=true)</script><div class="top"><div class="wrap"><b>INDEPENDENT JOURNALISM. CLEAR PERSPECTIVES.</b><a href="/login">Staff sign in</a></div></div>
<header class="wrap"><a class="logo" href="/news">VANTAGE <span>NEWS</span></a></header>
<nav aria-label="Sections"><div class="wrap"><a href="/news"${desk ? '' : ' class="on"'}>Home</a>${DESKS.map((d) => `<a href="/news?desk=${d}"${d === desk ? ' class="on"' : ''}>${d}</a>`).join('')}</div></nav>
<main class="wrap">${main}</main></body></html>`;
const link = (a: any, inner: string) => `<a data-id="${a.id}" href="/news/${a.id}">${inner}</a>`;
const dek = (body: string | null) => esc((body ?? '').replace(/\s+/g, ' ').slice(0, 160));
const img = (a: any) => (a.image ? `<img src="/img/${esc(a.image)}" alt="" loading="lazy">` : '');
const card = (a: any) => link(a, `${img(a)}<span class="kick">${esc(a.desk)}</span><h3>${esc(a.headline)}</h3><small>By ${esc(a.author)}</small>`);
const clicks = `<script>document.addEventListener('click',e=>{const a=e.target.closest('a[data-id]');if(a)navigator.sendBeacon('/api/v1/track/'+a.dataset.id,new Blob(['{"kind":"click"}'],{type:'application/json'}))})</script>`;

@Controller('news')
export class NewsController {
  @Get()
  async list(@Query('desk') q: string, @Res() res: any) {
    const desk = DESKS.includes(q) ? q : '';
    const [lead, ...rest] = await all(`SELECT a.id, a.headline, a.desk, a.body, a.image, u.full_name author FROM articles a JOIN users u ON u.id = a.author_id
      WHERE a.status = 'PUBLISHED' AND (? = '' OR a.desk = ?) ORDER BY a.id DESC LIMIT 20`, [desk, desk]);
    const main = lead
      ? `${desk ? `<h1 class="band">${desk}</h1>` : ''}<div class="cols"><section class="lead">${link(lead, `${img(lead)}<span class="kick">${esc(lead.desk)} · Lead report</span><h2>${esc(lead.headline)}</h2><p class="dek">${dek(lead.body)}</p><small>By ${esc(lead.author)}</small>`)}</section>
        <aside class="rail"><h2>Top stories</h2>${rest.slice(0, 4).map((a) => link(a, `<span class="kick">${esc(a.desk)}</span><h3>${esc(a.headline)}</h3>`)).join('')}</aside></div>${rest.length > 4 ? `<h2 class="band">${desk ? `More in ${desk}` : 'Across Nigeria &amp; the World'}</h2><div class="grid">${rest.slice(4).map(card).join('')}</div>` : ''}`
      : '<p>No stories in this section yet.</p>';
    res.type('html').send(page(desk || 'Latest', '/news', main + clicks, desk));
  }

  @Get(':id')
  async article(@Param('id', ParseIntPipe) id: number, @Res() res: any) {
    const [a] = await all(`SELECT a.headline, a.body, a.desk, a.image, u.full_name author FROM articles a JOIN users u ON u.id = a.author_id WHERE a.id = ? AND a.status = 'PUBLISHED'`, [id]);
    if (!a) throw new NotFoundException();
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.headline, author: { '@type': 'Person', name: a.author }, ...(a.image ? { image: `${site()}/img/${a.image}` } : {}) }).replace(/</g, '\\u003c');
    // Counts visible time and deepest scroll; sent once, when the reader first leaves or hides the page.
    const track = `<script>const send=b=>navigator.sendBeacon('/api/v1/track/${id}',new Blob([JSON.stringify(b)],{type:'application/json'}));
send({kind:'view'});let seconds=0,depth=0,sent=false;
const scan=()=>{depth=Math.max(depth,Math.min(100,Math.round((scrollY+innerHeight)/document.documentElement.scrollHeight*100)))};addEventListener('scroll',scan);scan();
setInterval(()=>{if(!document.hidden&&seconds<1800)seconds++},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!sent){sent=true;send({kind:'read',seconds,depth})}})</script>`;
    const most = await all(`SELECT a.id, a.headline FROM articles a LEFT JOIN article_events e ON e.article_id = a.id AND e.kind = 'view'
      WHERE a.status = 'PUBLISHED' AND a.id <> ? GROUP BY a.id ORDER BY a.views + COUNT(e.id) DESC LIMIT 3`, [id]);
    const minutes = Math.max(1, Math.round((a.body ?? '').split(/\s+/).length / 200));
    const main = `<div class="cols"><article><span class="kick">${esc(a.desk)}</span><h1>${esc(a.headline)}</h1><p class="by"><b>${esc(a.author)}</b><br><small>${minutes} min read</small></p>${img(a)}<div class="text">${esc(a.body ?? '')}</div></article>
      <aside class="rail"><h2>Most read</h2>${most.map((m, i) => link(m, `<h3><i>0${i + 1}</i>${esc(m.headline)}</h3>`)).join('')}</aside></div>`;
    res.type('html').send(page(a.headline, `/news/${id}`, main + clicks + track, a.desk, `<script type="application/ld+json">${ld}</script>${a.image ? `<meta property="og:image" content="${esc(`${site()}/img/${a.image}`)}">` : ''}`));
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
