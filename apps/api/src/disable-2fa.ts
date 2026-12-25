// For someone who lost their phone. Run on the server: set TWO_FA_EMAIL, then npm run disable-2fa
import { db, run } from './db';
(async () => {
  const email = process.env.TWO_FA_EMAIL?.toLowerCase();
  if (!email) throw new Error('Set TWO_FA_EMAIL');
  const r = await run('UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE email = ?', [email]);
  console.log(r.affectedRows ? 'Two-factor sign-in turned off' : 'No such user');
  await db.end();
})();
