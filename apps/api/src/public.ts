import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import { sectionNames } from './sections';
import { HUBS } from './hubs';
import { plain, render } from './format';
import { adSlot } from './ads';
import { settings } from './settings';
import { all, run } from './db';

export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const site = () => (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');

// Follows design screens 04-07 (homepage) and 11 (article).
const CSS = `:root{--ink:#111827;--red:#B4232D;--gold:#D6A84B;--line:#E5E7EB;--mut:#64748B;--off:#F7F7F5}
*{box-sizing:border-box}body{margin:0;font:14px/1.55 Inter,system-ui,sans-serif;color:var(--ink);background:#fff}a{color:inherit;text-decoration:none}a:hover h2,a:hover h3{color:var(--red)}
.wrap{max-width:1248px;margin:auto;padding:0 24px}.row{display:flex;justify-content:space-between;align-items:center;gap:16px}.top{background:var(--ink);color:#fff;font-size:12px;padding:6px 0}.top b{color:var(--gold);letter-spacing:.04em}
h1,h2,h3,.logo{font-family:'Playfair Display',Georgia,serif;line-height:1.18;margin:0}.mast{padding-block:20px}.logo{font-size:36px;font-weight:800}.logo i{font-style:normal;background:var(--ink);color:#fff;border-top:3px solid var(--gold);padding:0 8px;margin-right:6px}.logo span{color:var(--red)}
.motto{font-size:12px;font-weight:700;letter-spacing:.18em}.btn{background:var(--red);color:#fff;border-radius:3px;padding:9px 16px;font-weight:600}
nav{border-block:1px solid var(--ink);border-bottom-width:2px}nav .wrap{display:flex;justify-content:space-between;gap:24px;overflow-x:auto;padding-block:11px;font-size:12px;font-weight:700;text-transform:uppercase;white-space:nowrap}nav .on,.kick{color:var(--red)}
.flash{background:var(--off);border-bottom:1px solid var(--line);padding:8px 0;font-weight:500}.flash b{background:var(--red);color:#fff;font-size:11px;padding:3px 8px;margin-right:12px}
.kick{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}small{color:var(--mut)}main.wrap{padding-block:28px 56px}
.cols{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,3.6fr);gap:40px}.lead h2{font-size:40px;margin:12px 0}.dek{font:17px/1.65 'Source Serif 4',Georgia,serif;color:#475569;margin:8px 0}
.head{border-bottom:2px solid var(--ink);padding-bottom:8px;margin:0 0 4px}.band{margin:48px 0 18px;font-size:30px}
.item{display:block;border-bottom:1px solid var(--line);padding:14px 0}.item h3{font-size:17px;margin:4px 0}.item p{margin:4px 0;color:#475569;font-size:13px}
img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block;margin-bottom:10px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:30px}.grid h3{font-size:20px;margin:6px 0}
.four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px}.most{background:var(--off);padding:20px;margin-top:40px}.item h3 i{font:700 26px 'Playfair Display',serif;color:var(--red);margin-right:10px}
article h1{font-size:40px;margin:10px 0 14px}.by{border-bottom:1px solid var(--line);padding-bottom:16px}.text{font:18px/1.75 'Source Serif 4',Georgia,serif;max-width:640px}
input,select{font:inherit;padding:10px;border:1px solid #cbd5e1;border-radius:3px}.find{display:flex;flex-wrap:wrap;gap:10px;background:var(--off);padding:18px}.find input[type=search]{flex:1 1 220px}button.btn{border:0;cursor:pointer}
.result{display:grid;grid-template-columns:210px minmax(0,1fr);gap:20px;padding:18px 0;border-bottom:1px solid var(--line)}.result h3{font-size:22px;margin:4px 0}.result p{color:#475569;margin:4px 0}.result>div:only-child{grid-column:1/-1}
.person{border:1px solid var(--line);padding:18px}.person i{display:inline-block;background:var(--ink);color:#fff;font:700 20px var(--head);padding:12px;margin-bottom:8px}@media(max-width:600px){.result{grid-template-columns:100px minmax(0,1fr)}.result p{display:none}.result h3{font-size:17px}}
.tabs{display:flex;gap:22px;overflow-x:auto;font-size:12px;font-weight:700;text-transform:uppercase;white-space:nowrap;margin-bottom:14px}.tabs .on{color:var(--red);border-bottom:2px solid var(--red)}.hub{font-size:40px;border:0}
.feature{display:grid;grid-template-columns:1.2fr 1fr;gap:28px;background:var(--off);border-top:3px solid var(--gold);padding:24px;margin-top:20px}.feature h2{font-size:32px;margin:10px 0}.feature>div:only-child{grid-column:1/-1}
.feature.dark{background:var(--ink);color:#fff;border-color:var(--red)}.feature.dark small{color:#cbd5e1}@media(max-width:700px){.feature{grid-template-columns:1fr}.hub{font-size:28px}}
.ad{background:var(--off);border:1px solid var(--line);text-align:center;padding:12px;margin-top:32px}.ad small{display:block;font-size:10px;letter-spacing:.1em}.ad a{display:block}.ad img{aspect-ratio:auto;max-height:200px;width:auto;max-width:100%;margin:8px auto}
.topic{display:inline-block;border:1px solid var(--line);padding:4px 10px;margin:0 8px 8px 0;font-size:12px;font-weight:700}
nav .wrap{gap:16px;font-size:11px}.actions{display:flex;gap:16px;align-items:center}.band.row h2{font-size:28px}.box{border:1px solid var(--line);background:var(--off);padding:16px;display:block}.box h3{font-size:19px;margin:6px 0}
.darkband{background:var(--ink);color:#fff;padding:24px;margin-top:48px;border-top:3px solid var(--gold)}.darkband h2{margin-bottom:18px}.darkband .box{background:transparent;border-color:#334155}.darkband small{color:#cbd5e1}
.brief{display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;align-items:center;background:var(--off);border-top:3px solid var(--red);padding:28px;margin-top:48px}.brief input{width:280px;max-width:100%;margin-right:8px}.brief h2{text-transform:uppercase}
.foot{display:grid;grid-template-columns:2fr 1fr 1fr;gap:24px;padding-bottom:24px;border-bottom:1px solid #334155}.foot a{display:block;margin-top:6px}.foot .logo{font-size:22px;margin:0}.foot .logo span{color:var(--gold)}.legal{padding-top:14px;flex-wrap:wrap}
.who{display:flex;gap:12px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:16px;margin-bottom:18px}.who i{font:700 15px var(--head);font-style:normal;background:var(--ink);color:#fff;border-radius:50%;width:42px;height:42px;display:grid;place-items:center}.who div{margin-right:auto}
@media(max-width:700px){.foot{grid-template-columns:1fr}}
.text h2{font-size:26px;margin:28px 0 10px}.text blockquote{margin:24px 0;padding:14px 20px;border-left:3px solid var(--red);background:var(--off);font:italic 700 22px/1.4 var(--head)}.text figure{margin:24px 0}.text figcaption{font:12px var(--ui);color:var(--mut)}.text a{color:var(--red);text-decoration:underline}
.opinion{text-align:center}.opinion .who,.opinion .text{text-align:left}.opinion h1{font-style:italic}.opinion .kick::after{content:' · The views are the author’s own';color:var(--mut);text-transform:none;font-weight:500}.opinion .text{margin:0 auto;border-top:3px solid var(--gold);padding-top:8px}
footer{background:var(--ink);color:#fff;border-top:3px solid var(--red);padding:24px 0;font-size:12px}
#bar{position:fixed;top:0;left:0;height:3px;width:40%;background:var(--red);z-index:9;animation:go 1s infinite}@keyframes go{from{left:-40%}to{left:100%}}
@media(max-width:900px){.cols,.grid{grid-template-columns:1fr}.four{grid-template-columns:repeat(2,minmax(0,1fr))}.lead h2,article h1{font-size:30px}.motto,.top span{display:none}.actions{gap:8px;font-size:12px}.mast{gap:8px;padding-inline:12px}.actions .btn{display:none}.logo{font-size:22px;white-space:nowrap}.btn,.top a{white-space:nowrap}.btn{padding:7px 10px;font-size:12px}.top b{font-size:10px}}`;

export const page = (title: string, path: string, main: string, desk = '', head = '', flash = '', sections: string[] = []) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · VANTAGE NEWS</title>
<meta name="description" content="${esc(settings.description)}">${settings.indexable ? '' : '<meta name="robots" content="noindex,nofollow">'}
<link rel="canonical" href="${esc(site() + path)}"><meta property="og:title" content="${esc(title)}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&family=Playfair+Display:wght@700;800&family=Source+Serif+4&display=swap"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/brand.css"><style>${CSS}</style>${head}</head>
<body><div id="bar" role="progressbar" aria-label="Loading" hidden></div><script>addEventListener('click',e=>{const a=e.target.closest('a[href^="/"]');if(a&&!a.target&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.button===0)document.getElementById('bar').hidden=false});addEventListener('pageshow',()=>document.getElementById('bar').hidden=true)</script>
<div class="top"><div class="wrap row"><div><span>${new Date().toLocaleDateString('en-GB', { dateStyle: 'full', timeZone: 'Africa/Lagos' })} &nbsp;|&nbsp; </span><b>${esc(settings.tagline)}</b></div><a href="/login">Staff sign in</a></div></div>
<header class="wrap row mast"><a class="logo" href="/news"><img class="mono" src="/favicon.svg" alt="">VANTAGE <span>NEWS</span></a><div class="motto">${esc(settings.motto)}</div><div class="actions"><a href="/news/search">Search</a><a href="/news/account">Account</a><a class="btn" href="/news/newsletter">Subscribe</a></div></header>
<nav aria-label="Sections"><div class="wrap"><a href="/news"${desk ? '' : ' class="on"'}>Home</a>${sections.map((d) => `<a href="/news?desk=${encodeURIComponent(d)}"${d === desk ? ' class="on"' : ''}>${esc(d)}</a>`).join('')}</div></nav>${flash}
<main class="wrap">${main}</main><footer><div class="wrap"><div class="foot"><div><a class="logo" href="/news">VANTAGE <span>NEWS</span></a><p>${esc(settings.tagline)}</p></div>
<div><b>Publication</b><a href="/news/authors">Our journalists</a><a href="/news/archive">Archive</a><a href="/news/newsletter">Newsletter</a></div>
<div><b>Newsroom</b><a href="/register">Write for us</a><a href="/login">Staff sign in</a><a href="/news/privacy">Privacy</a></div></div>
<div class="row legal"><span>© 2026 Vantage News. All rights reserved.</span><span>${esc(settings.motto)}</span></div></div></footer></body></html>`;

export const link = (a: any, inner: string, cls = '') => `<a data-id="${a.id}" href="/news/${a.id}"${cls ? ` class="${cls}"` : ''}>${inner}</a>`;
export const img = (a: any) => (a.image ? `<img src="/img/${esc(a.image)}" alt="" loading="lazy">` : '');
export const dek = (a: any, n = 180) => esc(plain(a.body ?? '').slice(0, n).replace(/\s\S*$/, '…'));
const minutes = (body: string | null) => Math.max(1, Math.round((body ?? '').split(/\s+/).length / 200));
const ago = (m: number | null) => (m == null ? '' : m < 60 ? `${Math.max(1, m)} mins ago` : m < 1440 ? `${Math.floor(m / 60)} hr${m < 120 ? '' : 's'} ago` : `${Math.floor(m / 1440)} day${m < 2880 ? '' : 's'} ago`);
const kicker = (a: any) => `<span class="kick">${esc(a.desk)}</span> <small>${ago(a.age)}</small>`;
const card = (a: any) => link(a, `${img(a)}${kicker(a)}<h3>${esc(a.headline)}</h3><small>By ${esc(a.author)} · ${minutes(a.body)} min read</small>`);
export const clicks = `<script>document.addEventListener('click',e=>{const a=e.target.closest('a[data-id]');if(a)navigator.sendBeacon('/api/v1/track/'+a.dataset.id,new Blob(['{"kind":"click"}'],{type:'application/json'}))})</script>`;
export const published = `SELECT a.id, a.headline, a.desk, a.body, a.image, u.full_name author, a.author_id, TIMESTAMPDIFF(MINUTE, a.reviewed_at, now()) age
  FROM articles a JOIN users u ON u.id = a.author_id WHERE a.status = 'PUBLISHED'`;
const mostRead = async (not = 0) => {
  const rows = await all(`SELECT a.id, a.headline FROM articles a LEFT JOIN article_events e ON e.article_id = a.id AND e.kind = 'view'
    WHERE a.status = 'PUBLISHED' AND a.id <> ? GROUP BY a.id ORDER BY a.views + COUNT(e.id) DESC LIMIT 4`, [not]);
  return rows.map((m, i) => link(m, `<h3><i>0${i + 1}</i>${esc(m.headline)}</h3>`, 'item')).join('');
};

const briefing = `<section class="brief"><div><p class="kick">The morning briefing</p><h2>Stay informed. Stay ahead.</h2></div><form id="bf"><input type="email" name="email" required placeholder="Enter your email address" aria-label="Email address"><button class="btn">Subscribe</button><p id="bm" role="status"></p></form></section>
<script>document.getElementById('bf').onsubmit=e=>{e.preventDefault();const m=document.getElementById('bm');fetch('/api/v1/newsletter',{method:'POST',headers:{'content-type':'application/json','x-requested-with':'vantage'},body:JSON.stringify({email:e.target.email.value})}).then(r=>{if(!r.ok)throw 0;m.textContent='Check your inbox to confirm.'}).catch(()=>m.textContent='Please try again shortly.')}</script>`;

@Controller('news')
export class NewsController {
  @Get()
  async list(@Query('desk') q: string, @Res() res: any) {
    const sections = await sectionNames();
    const desk = sections.includes(q) ? q : '';
    const [lead, ...rest] = await all(`${published} AND (? = '' OR a.desk = ?) ORDER BY a.reviewed_at DESC, a.id DESC LIMIT 40`, [desk, desk]);
    let main = '<p>No stories in this section yet.</p>';
    let flash = '';
    if (lead) {
      flash = `<div class="flash"><div class="wrap"><b>LATEST</b>${link(lead, esc(lead.headline))}</div></div>`;
      const top = rest.slice(0, 4);
      const more = rest.slice(4, 10);
      const of = (...d: string[]) => rest.filter((a) => d.includes(a.desk)).slice(0, 3);
      const head = (t: string, d?: string) => `<div class="head band row"><h2>${t}</h2>${d ? `<a class="kick" href="/news?desk=${encodeURIComponent(d)}">View all →</a>` : ''}</div>`;
      const text = (a: any) => link(a, `${kicker(a)}<h3>${esc(a.headline)}</h3><p>${dek(a, 110)}</p><small>By ${esc(a.author)}</small>`, 'box');
      main = `${desk ? `<h1 class="head band" style="margin-top:0">${desk}</h1>` : ''}<div class="cols"><section class="lead">${link(lead, `${img(lead)}${kicker(lead)}<h2>${esc(lead.headline)}</h2><p class="dek">${dek(lead)}</p><small><b>By ${esc(lead.author)}</b> · ${minutes(lead.body)} min read</small>`)}</section>
        <aside><h2 class="head">Top Stories</h2>${top.map((a) => link(a, `${kicker(a)}<h3>${esc(a.headline)}</h3><p>${dek(a, 100)}</p>`, 'item')).join('')}</aside></div>
        ${await adSlot('home')}
        ${more.length ? `${head(desk ? `More in ${desk}` : 'Across Nigeria &amp; The World')}<div class="grid">${more.map(card).join('')}</div>` : ''}`;
      if (!desk) {
        const dark = of('Investigations', 'Special Reports');
        const opinion = of('Opinion', 'Explainers');
        const columns = ['Sports', 'Entertainment', 'Technology', 'Education', 'Business', 'Metro']
          .map((d) => [d, rest.find((a) => a.desk === d)] as const).filter(([, a]) => a);
        main += `<div class="cols"><section>${head('Latest News')}${rest.slice(10, 14).map((a) => link(a, `${img(a)}<div>${kicker(a)}<h3>${esc(a.headline)}</h3><p>${dek(a, 110)}</p></div>`, 'result')).join('')}</section>
          <aside>${head('Most Read')}${await mostRead()}</aside></div>
          ${dark.length ? `<section class="darkband"><h2>Investigations &amp; Special Reports</h2><div class="grid">${dark.map(text).join('')}</div></section>` : ''}
          ${opinion.length ? `${head('Opinion &amp; Editorial', 'Opinion')}<div class="grid">${opinion.map(text).join('')}</div>` : ''}
          ${columns.length ? `<div class="grid" style="margin-top:40px">${columns.map(([d, a]) => `<div>${`<h2 class="head">${d}</h2>`}${card(a)}</div>`).join('')}</div>` : ''}
          ${briefing}`;
      }
    }
    if (HUBS[desk]) {
      const [title, intro] = HUBS[desk];
      const tabs = Object.keys(HUBS).filter((h) => sections.includes(h))
        .map((h) => `<a href="/news?desk=${encodeURIComponent(h)}"${h === desk ? ' class="on"' : ''}>${h}</a>`).join('');
      main = `<div class="tabs">${tabs}</div><h1 class="head hub">${esc(title)}</h1><p class="dek">${esc(intro)}</p>` + (lead
        ? `${link(lead, `${img(lead)}<div>${kicker(lead)}<h2>${esc(lead.headline)}</h2><p>${dek(lead)}</p><small>By ${esc(lead.author)} · ${minutes(lead.body)} min read</small></div>`, desk === 'Investigations' ? 'feature dark' : 'feature')}
          ${rest.length ? `<h2 class="head band">More ${esc(desk)}</h2><div class="grid">${rest.map(card).join('')}</div>` : ''}`
        : '<p>No stories here yet.</p>');
    }
    res.type('html').send(page(desk || 'Latest', '/news', main + clicks, desk, '', flash, sections));
  }

  @Get(':id')
  async article(@Param('id', ParseIntPipe) id: number, @Res() res: any) {
    const [a] = await all(`${published} AND a.id = ?`, [id]);
    if (!a) throw new NotFoundException();
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.headline, author: { '@type': 'Person', name: a.author }, ...(a.image ? { image: `${site()}/img/${a.image}` } : {}) }).replace(/</g, '\\u003c');
    // Counts visible time and deepest scroll; sent once, when the reader first leaves or hides the page.
    const track = `<script>const send=b=>navigator.sendBeacon('/api/v1/track/${id}',new Blob([JSON.stringify(b)],{type:'application/json'}));
send({kind:'view'});fetch('/api/v1/readers/history/${id}',{method:'POST',headers:{'x-requested-with':'vantage'}});let seconds=0,depth=0,sent=false;
const scan=()=>{depth=Math.max(depth,Math.min(100,Math.round((scrollY+innerHeight)/(document.querySelector('article').getBoundingClientRect().bottom+scrollY)*100)))};addEventListener('scroll',scan);scan();
setInterval(()=>{if(!document.hidden&&seconds<1800)seconds++},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!sent){sent=true;send({kind:'read',seconds,depth})}})</script>`;
    const [m] = a.image ? await all('SELECT alt, credit FROM media WHERE name = ?', [a.image]) : [];
    const hero = a.image ? `<figure style="margin:0 0 16px"><img src="/img/${esc(a.image)}" alt="${esc(m?.alt ?? '')}">${m?.credit ? `<figcaption><small>Photo: ${esc(m.credit)}</small></figcaption>` : ''}</figure>` : '';
        const comments = await all(`SELECT name, body, DATE_FORMAT(created_at, '%e %b %Y') day FROM comments WHERE article_id = ? AND status = 'APPROVED' ORDER BY id LIMIT 200`, [id]);
    const discussion = `<section id="comments" style="max-width:640px;margin-top:40px"><h2 class="head">Comments (${comments.length})</h2>${comments.map((c) => `<div class="item"><b>${esc(c.name)}</b> <small>${esc(c.day)}</small><p style="white-space:pre-wrap">${esc(c.body)}</p></div>`).join('') || '<p>No comments yet.</p>'}
      <form id="cf"><p><input name="name" required minlength="2" maxlength="60" placeholder="Your name" aria-label="Your name" style="width:100%"></p><p><textarea name="body" required minlength="3" maxlength="1000" rows="4" placeholder="Join the discussion" aria-label="Comment" style="width:100%;font:inherit;padding:10px"></textarea></p><input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px"><button class="btn">Post comment</button> <span id="cm" role="status"></span><p><small>Comments appear after an editor approves them.</small></p></form></section>
      <script>document.getElementById('cf').onsubmit=e=>{e.preventDefault();const f=e.target,m=document.getElementById('cm');fetch('/api/v1/comments/${id}',{method:'POST',headers:{'content-type':'application/json','x-requested-with':'vantage'},body:JSON.stringify(Object.fromEntries(new FormData(f)))}).then(r=>{if(!r.ok)throw 0;f.reset();m.textContent='Thank you. Your comment is waiting for approval.'}).catch(()=>m.textContent='That did not work. Please try again shortly.')}</script>`;
    const topics = (await all('SELECT tag FROM article_tags WHERE article_id = ? ORDER BY tag', [id]))
      .map((t) => `<a class="topic" href="/news/topic/${encodeURIComponent(t.tag)}">${esc(t.tag)}</a>`).join('');
    const related = await all(`${published} AND a.desk = ? AND a.id <> ? ORDER BY a.reviewed_at DESC LIMIT 2`, [a.desk, id]);
    const more = (related.length ? `<h2 class="head band">Related Stories</h2><div class="grid">${related.map(card).join('')}</div>` : '') + briefing;
    const main = `<div class="cols"><article class="${a.desk === 'Opinion' ? 'opinion' : ''}"><small><a href="/news">Home</a> / <a href="/news?desk=${encodeURIComponent(a.desk)}">${esc(a.desk)}</a></small><p class="kick">${esc(a.desk)}</p><h1>${esc(a.headline)}</h1><p class="dek">${dek(a)}</p><div class="who"><i>${esc(a.author.split(' ').map((w: string) => w[0]).slice(0, 2).join(''))}</i><div><b><a href="/news/authors/${a.author_id}">${esc(a.author)}</a></b><br><small>${ago(a.age)} · ${minutes(a.body)} min read</small></div><button class="btn" type="button" onclick="(navigator.share?navigator.share({url:location.href,title:document.title}):navigator.clipboard.writeText(location.href).then(()=>this.textContent='Link copied')).catch(()=>{})">Share</button><button class="btn" type="button" onclick="fetch('/api/v1/readers/saved/${id}',{method:'POST',headers:{'x-requested-with':'vantage'}}).then(r=>{if(r.status==401)location.href='/news/account';else if(r.ok)this.textContent='Saved'})">Save</button></div>${hero}<div class="text">${render(a.body ?? '')}</div><p>${topics}</p></article>
      <aside><h2 class="head">Most Read</h2>${await mostRead(id)}${await adSlot('article')}</aside></div>`;
    const og = a.image ? `<meta property="og:image" content="${esc(`${site()}/img/${a.image}`)}">` : '';
    res.type('html').send(page(a.headline, `/news/${id}`, main + more + discussion + clicks + track, a.desk, `<script type="application/ld+json">${ld}</script>${og}`, '', await sectionNames()));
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
