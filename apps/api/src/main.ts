import { NestFactory } from '@nestjs/core';
import { AppModule } from './app';
import { migrate } from './db';
import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
(async () => {
  await migrate();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  // Inline scripts and styles are still allowed; the rest blocks outside code, framing and form hijacking.
  const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
  app.disable('x-powered-by');
  app.use((_req: any, res: any, next: any) => {
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    next();
  });
  app.useBodyParser('json', { limit: '1mb' }); // long articles
  app.useStaticAssets(join(__dirname, '../public'));
  app.use((req: any, res: any, next: any) => { if (!/^\/(news|img\/)/.test(req.path)) res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
  app.getHttpAdapter().get('/', (_req: any, res: any) => res.redirect('/news'));
  for (const path of ['/login', '/register', '/verify-email', '/forgot-password', '/reset-password'])
    app.getHttpAdapter().get(path, (_req: any, res: any) => res.sendFile(join(__dirname, '../../cms-web/index.html')));
  await app.listen(process.env.PORT ?? 3000);
})();
