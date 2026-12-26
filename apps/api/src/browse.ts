import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { all } from './db';
import { clicks, dek, esc, img, link, page, published } from './public';
import { sectionNames } from './sections';
import { expand, suggest } from './search';
import { accountPage } from './account-page';

// Search (design 15-16), archive (31-32) and authors (17-20).
const SIZE = 10;
const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 80) : '');
const row = (a: any) => link(a, `${img(a)}<div><span class="kick">${esc(a.desk)}</span> <small>${esc(a.day)}</small><h3>${esc(a.headline)}</h3><p>${dek(a, 140)}</p></div>`, 'result');

async function listing(path: string, query: any, res: any) {
  const archive = path === '/news/archive';
  const sections = await sectionNames();
  const q = str(query.q);
  const desk = sections.includes(str(query.desk)) ? str(query.desk) : '';
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(str(query.month)) ? str(query.month) : '';
  const n = Math.min(Math.max(parseInt(str(query.page), 10) || 1, 1), 500);
  let where = '';
  const args: unknown[] = [];
  const terms = q ? await expand(q) : [];
  if (q && !terms.length) where += ' AND 0';
  for (const variants of terms) {
    where += ` AND (${variants.map(() => 'a.headline LIKE ? OR a.body LIKE ? OR u.full_name LIKE ?').join(' OR ')})`;
    for (const v of variants) args.push(`%${v}%`, `%${v}%`, `%${v}%`);
  }
  if (desk) (where += ' AND a.desk = ?'), args.push(desk);
  if (month) (where += " AND DATE_FORMAT(a.reviewed_at, '%Y-%m') = ?"), args.push(month);
  const sql = `${published}${where}`;
  const [{ total }] = await all(`SELECT COUNT(*) total FROM (${sql}) x`, args);
  const rows = archive || q || desk
    ? await all(`SELECT x.*, DATE_FORMAT(x.at, '%e %b %Y') day FROM (${sql.replace('SELECT a.id,', 'SELECT a.reviewed_at at, a.id,')}) x ORDER BY x.at DESC, x.id DESC LIMIT ${SIZE} OFFSET ${(n - 1) * SIZE}`, args)
    : [];
  const pages = Math.ceil(total / SIZE);
  const to = (p: number) => esc(`${path}?${new URLSearchParams({ q, desk, month, page: String(p) })}`);
  const title = archive ? 'Vantage News Archive' : q ? `Results for “${q}”` : 'Search';
  const main = `<h1 class="head band" style="margin-top:0">${esc(title)}</h1>
    <form class="find" action="${path}"><input type="search" name="q" value="${esc(q)}" placeholder="Keywords, headline or reporter" aria-label="Keywords" autocomplete="off" id="q">
    <select name="desk" aria-label="Section"><option value="">All sections</option>${sections.map((s) => `<option${s === desk ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
    ${archive ? `<input type="month" name="month" value="${month}" aria-label="Month">` : ''}<button class="btn">Search</button></form><div id="sug" role="listbox" aria-label="Suggestions"></div>
    <script>let t;const q=document.getElementById('q'),sug=document.getElementById('sug');q.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{const v=q.value;fetch('/news/suggest?q='+encodeURIComponent(v)).then(r=>r.json()).then(list=>{if(v!==q.value)return;sug.replaceChildren(...list.map(s=>{const a=document.createElement('a');a.href='/news/'+s.id;a.textContent=s.headline;a.className='item';a.setAttribute('role','option');return a}))}).catch(()=>{})},200)}</script>
    ${rows.length ? `<p><small>${total} stor${total === 1 ? 'y' : 'ies'}</small></p>${rows.map(row).join('')}` : `<p>${archive || q || desk ? 'No matching stories found. Try broader words or all sections.' : 'Enter a word to search.'}</p>`}
    ${rows.length && pages > 1 ? `<p class="row">${n > 1 ? `<a href="${to(n - 1)}">← Previous</a>` : '<span></span>'}<small>Page ${n} of ${pages}</small>${n < pages ? `<a href="${to(n + 1)}">Next →</a>` : '<span></span>'}</p>` : ''}`;
  res.type('html').send(page(title, path, main + clicks, '', '<meta name="robots" content="noindex,follow">', '', sections));
}

@Controller('news')
export class BrowseController {
  @Get('search')
  search(@Query() q: any, @Res() res: any) {
    return listing('/news/search', q, res);
  }

  @Get('newsletter')
  async newsletter(@Res() res: any) {
    const main = `<div style="max-width:620px;margin:auto"><p class="kick">Newsletter</p><h1 class="head hub">The Vantage Briefing</h1><p class="dek">News and analysis from Nigeria, Africa and the world, in your inbox.</p>
      <form id="news" class="find"><input type="email" name="email" required placeholder="Your email address" aria-label="Email address" style="flex:1 1 220px"><button class="btn">Subscribe</button></form>
      <p><button id="act" class="btn" hidden></button></p><p id="msg" role="status"></p><p><small>We send a confirmation link first. We store only your email address, and you can unsubscribe at any time.</small></p></div>
      <script>const msg=document.getElementById('msg'),post=(p,b)=>fetch('/api/v1/newsletter'+p,{method:'POST',headers:{'content-type':'application/json','x-requested-with':'vantage'},body:JSON.stringify(b)}).then(r=>{if(!r.ok)throw 0});
      document.getElementById('news').onsubmit=e=>{e.preventDefault();post('',{email:e.target.email.value}).then(()=>msg.textContent='Check your inbox for the confirmation link.').catch(()=>msg.textContent='That did not work. Please try again shortly.')};
      const [kind,token]=location.hash.slice(1).split('=');if(token&&(kind=='confirm'||kind=='unsubscribe')){history.replaceState(null,'',location.pathname);const b=document.getElementById('act');b.hidden=false;b.textContent=kind=='confirm'?'Confirm my subscription':'Unsubscribe me';
      b.onclick=()=>post('/'+kind,{token}).then(()=>{b.hidden=true;msg.textContent=kind=='confirm'?'You are subscribed.':'You are unsubscribed.'}).catch(()=>msg.textContent='This link is no longer valid.')}</script>`;
    res.type('html').send(page('Newsletter', '/news/newsletter', main, '', '', '', await sectionNames()));
  }

  @Get('topic/:tag')
  async topic(@Param('tag') tag: string, @Res() res: any) {
    const rows = await all(`SELECT x.*, DATE_FORMAT(x.at, '%e %b %Y') day FROM (${published.replace('SELECT a.id,', 'SELECT a.reviewed_at at, a.id,')} AND EXISTS (SELECT 1 FROM article_tags t WHERE t.article_id = a.id AND t.tag = ?)) x ORDER BY x.at DESC LIMIT 50`, [tag.slice(0, 40)]);
    if (!rows.length) throw new NotFoundException();
    const main = `<p class="kick">Topic</p><h1 class="head band" style="margin-top:0">${esc(tag)}</h1>${rows.map(row).join('')}`;
    res.type('html').send(page(tag, `/news/topic/${encodeURIComponent(tag)}`, main + clicks, '', '', '', await sectionNames()));
  }

  // Keep this in step with what the code really stores.
  @Get('privacy')
  async privacy(@Res() res: any) {
    const contact = process.env.CONTACT_EMAIL ? esc(process.env.CONTACT_EMAIL) : '[contact email not set]';
    const parts: [string, string][] = [
      ['Reading the news', 'We count page views, headline clicks, reading time and how far a page is scrolled. These records hold no name, cookie or IP address. Your IP address is held briefly in server memory to limit abuse. Fonts are loaded from Google, which receives your IP address.'],
      ['Comments', 'We store the name and comment you enter, and show them only if an editor approves. Comments stay until we delete them.'],
      ['Newsletter', 'We store your email address after you ask to subscribe. Unsubscribing deletes it from our list. Unconfirmed requests stay until we remove them.'],
      ['Reader accounts', 'If you create one, we store your name, email address, a protected form of your password the articles you save, your newsletter choices and, only if you turn it on, which articles you read. A sign-in cookie lasts up to 30 days. You can delete the account yourself, which removes this data.'],
      ['Journalist and staff accounts', 'We store your name, email address, a protected form of your password and a record of account and editorial decisions. A sign-in cookie lasts up to 8 hours.'],
      ['Sharing', 'Our email provider handles the messages we send you. We do not sell personal data.'],
      ['Your rights', `You may ask to see, correct or delete your data, or object to its use, under the Nigeria Data Protection Act. Write to ${contact}. You may also complain to the Nigeria Data Protection Commission.`],
    ];
    const main = `<article style="max-width:700px;margin:auto"><p class="kick">Legal</p><h1>Privacy Policy</h1><div class="text">${parts.map(([h, t]) => `<h2>${h}</h2><p>${t}</p>`).join('')}</div></article>`;
    res.type('html').send(page('Privacy Policy', '/news/privacy', main, '', '', '', await sectionNames()));
  }

  @Get('account')
  async account(@Res() res: any) {
    res.type('html').send(page('Your account', '/news/account', accountPage, '', '<meta name="robots" content="noindex">', '', await sectionNames()));
  }

  @Get('suggest')
  suggestions(@Query('q') q: unknown) {
    return suggest(str(q));
  }

  @Get('archive')
  archive(@Query() q: any, @Res() res: any) {
    return listing('/news/archive', q, res);
  }

  @Get('authors')
  async authors(@Res() res: any) {
    // Only people with published work, and never their email.
    const rows = await all(`SELECT u.id, u.full_name name, COUNT(*) n FROM users u JOIN articles a ON a.author_id = u.id AND a.status = 'PUBLISHED' GROUP BY u.id, u.full_name ORDER BY name`);
    const main = `<p class="kick">Vantage newsroom directory</p><h1 class="head band" style="margin-top:0">Journalists, Editors &amp; Contributors</h1><div class="grid">${rows.map((u) =>
      `<a class="person" href="/news/authors/${u.id}"><i>${esc(u.name.split(' ').map((w: string) => w[0]).slice(0, 2).join(''))}</i><h3>${esc(u.name)}</h3><small>${u.n} article${u.n === 1 ? '' : 's'} · View profile →</small></a>`).join('')}</div>`;
    res.type('html').send(page('Authors', '/news/authors', main, '', '', '', await sectionNames()));
  }

  @Get('authors/:id')
  async author(@Param('id', ParseUUIDPipe) id: string, @Res() res: any) {
    const rows = await all(`SELECT x.*, DATE_FORMAT(x.at, '%e %b %Y') day FROM (${published.replace('SELECT a.id,', 'SELECT a.reviewed_at at, a.id,')} AND u.id = ?) x ORDER BY x.at DESC LIMIT 50`, [id]);
    if (!rows.length) throw new NotFoundException();
    const main = `<p class="kick">Author</p><h1 class="head band" style="margin-top:0">${esc(rows[0].author)}</h1>${rows.map(row).join('')}`;
    res.type('html').send(page(rows[0].author, `/news/authors/${id}`, main + clicks, '', '', '', await sectionNames()));
  }
}
