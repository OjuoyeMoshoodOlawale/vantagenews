import { all, db, run } from './db';
import { SECTIONS } from './demo-stories';
// Fictional stories and random readership for local testing only. Called by seed.ts.
const STORIES: [string, string, number, string][] = [
  ['Politics', 'Lawmakers open public hearings on electoral technology bill', 2, 'Civic groups, party representatives and engineers are expected to present views on result transmission and audit trails.'],
  ['Business', 'Lenders widen credit lines for agro-processors ahead of harvest', 3, 'Several lenders say demand for working capital has risen as processors prepare storage and transport for the new season.'],
  ['Metro', 'Evening rail timetable extended to ease rush-hour crowding', 4, 'Operators will add departures on weekday evenings and review passenger numbers after the first month.'],
  ['Technology', 'Lagos startups test offline payments for market traders', 5, 'The pilot lets traders accept transfers when mobile networks are slow and reconcile them later in the day.'],
  ['Education', 'Universities expand laboratory access for final-year students', 6, 'A shared booking system will allow students from partner institutions to use equipment outside normal teaching hours.'],
  ['Sports', 'National side sharpens attack before qualifying double-header', 7, 'Coaches used an open training session to rehearse quicker transitions and set-piece routines.'],
  ['Entertainment', 'Independent film crews take storytelling back to the streets', 8, 'Young producers say real locations and local casts are helping small budgets travel further.'],
  ['Opinion', 'Why local government budgets deserve closer public attention', 2, 'Spending closest to citizens often receives the least scrutiny. Publishing simple quarterly summaries would be a start.'],
  ['Business', 'Port operators trial appointment system for container trucks', 3, 'Drivers book arrival slots in advance, with the aim of shortening queues on access roads.'],
  ['Metro', 'Neighbourhood groups map flood-prone drains before the rains', 8, 'Volunteers are recording blocked channels and sharing the list with sanitation officials.'],
  ['Politics', 'State assembly committee reviews rural road spending', 2, 'Members have asked for project lists, completion dates and photographs before the next sitting.'],
  ['Special Reports', 'Inside the classrooms preparing students for technical work', 6, 'Over several weeks, reporters visited workshops and laboratories to see what students practise.'],
  ['Explainers', 'How a state budget moves from proposal to spending', 2, 'A budget is drafted, examined by lawmakers, approved and then released in stages.'],
  ['Investigations', 'Following the paperwork behind a delayed road project', 3, 'Reporters compared project notices with what residents say has been built so far.'],
  ['Technology', 'Coding clubs bring software skills to secondary schools', 5, 'Mentors meet students weekly and help them build small tools for problems in their communities.'],
];

export async function demo() {
  const people = await all(`SELECT id FROM users WHERE email LIKE '%@demo.test' AND role = 'journalist' AND approval_status = 'APPROVED'`);
  for (const [i, [desk, headline, n, text]] of STORIES.entries()) {
    const body = `${text}\n\nPeople involved say the next few weeks will show whether the plan works in practice. Editors will follow up with figures and responses.\n\nThis is a fictional demo story for testing the website.`;
    await run(`INSERT IGNORE INTO articles (author_id, headline, desk, body, image, status, reviewed_at) VALUES (?,?,?,?,?,'PUBLISHED', now() - INTERVAL ? MINUTE)`,
      [people[i % people.length].id, headline, desk, body, `demo-${n}.jpg`, 25 + i * i * 21]);
  }
  await run(`UPDATE articles SET reviewed_at = now() - INTERVAL (id * 37) MINUTE WHERE reviewed_at IS NULL AND status = 'PUBLISHED'`);
  await run(`UPDATE articles SET body = CONCAT(headline, '.\n\nOfficials and people affected have set out their positions, and further details are expected in the coming days. Editors will follow up with figures and responses.\n\nThis is a fictional demo story for testing the website.') WHERE body LIKE 'Sample article text%'`);
  for (const [start, tag] of [['Nigeria’s 2027', 'Economy'], ['Lenders widen', 'Economy'], ['Apapa port', 'Ports'], ['Port operators', 'Ports'], ['Inside the grid', 'Power Grid'], ['Senate tax', 'Tax Reform']])
    await run('INSERT IGNORE INTO article_tags SELECT id, ? FROM articles WHERE headline LIKE ?', [tag, `${start}%`]);
  let k = 0;
  for (const [desk, [photos, topic, middle, quote, stories]] of Object.entries(SECTIONS))
    for (const [i, story] of stories.entries()) {
      const [headline, lead] = story.split('|');
      const body = `${lead}\n\n${middle}\n\n## What happens next\n\nThose involved plan to review progress after the first few weeks and publish what they learn.\n\n> ${quote}\n\n*Fictional demo story for testing the website.*`.replace(/\*/g, '');
      const r = await run(`INSERT IGNORE INTO articles (author_id, headline, desk, body, image, status, reviewed_at) VALUES (?,?,?,?,?,'PUBLISHED', now() - INTERVAL ? HOUR)`,
        [people[k % people.length].id, headline, desk, body, `demo-${photos[i % photos.length]}.jpg`, 3 + i * 29 + (k++ % 11) * 2]);
      if (r.affectedRows) await run('INSERT IGNORE INTO article_tags VALUES (?,?)', [r.insertId, topic]);
    }
  // Lengthen the short demo stories into full articles (still fictional).
  for (const a of await all(`SELECT a.id, a.body, a.desk FROM articles a JOIN users u ON u.id = a.author_id WHERE u.email LIKE '%@demo.test' AND a.body LIKE '%Fictional demo story%' AND CHAR_LENGTH(a.body) < 900`))
    await run('UPDATE articles SET body = ? WHERE id = ?', [longBody(a.body.split('\n\n')[0], a.desk), a.id]);
  const rows: unknown[][] = [];
  const pick = (max: number) => Math.floor(Math.random() * max);
  // Readership only for demo authors' stories that have none, so real articles are never touched.
  for (const a of await all(`SELECT a.id FROM articles a JOIN users u ON u.id = a.author_id WHERE a.status = 'PUBLISHED' AND u.email LIKE '%@demo.test'
    AND NOT EXISTS (SELECT 1 FROM article_events e WHERE e.article_id = a.id)`))
    for (let v = 40 + pick(160); v > 0; v--) {
      const at = new Date(Date.now() - pick(30 * 86_400) * 1000);
      rows.push([a.id, 'view', null, null, at]);
      if (v % 3 === 0) rows.push([a.id, 'click', null, null, at]);
      if (v % 2 === 0) rows.push([a.id, 'read', 20 + pick(400), Math.min(100, 30 + pick(90)), at]);
    }
  if (rows.length) await db.query('INSERT INTO article_events (article_id, kind, seconds, depth, created_at) VALUES ?', [rows]);
}

function longBody(lead: string, desk: string) {
  const area = desk.toLowerCase();
  return [lead,
    'For many residents, the question is not whether change is needed but whether it will last. Earlier efforts began with public meetings and confident timelines, then slowed when funding, staffing or coordination fell short. This time, those involved say they want progress to be measured openly.',
    'Early conversations show both interest and caution. Some people describe small improvements already, while others say they have seen nothing different in their own street, workplace or classroom. Both accounts matter, because a plan can work well in one place and barely reach another.',
    '## How it is meant to work',
    'The first stage is a limited trial. Organisers will record what is delivered, what it costs and who benefits, then compare the results with what was promised.',
    '1. Agree a clear starting point and publish it.\n2. Assign one named office to answer questions.\n3. Review progress after the first month.\n4. Change the plan where the evidence shows it is failing.',
    `> A good ${area} story is told by the people who live with the results.`,
    '## The obstacles',
    'Cost is the first concern. Transport, power and maintenance can turn a modest project into an expensive one, especially when nobody has budgeted for repairs. A second concern is information: notices often reach the best connected people first.',
    'Those who support the effort argue that a small, visible success would build confidence. Sceptics reply that confidence should follow results, not announcements.',
    '## What happens next',
    'Editors will return to the subject after the trial period, with the figures made available and the responses of those affected.',
    'This is a fictional demo story for testing the website.'].join('\n\n');
}
