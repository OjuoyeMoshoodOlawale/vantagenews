import { NestFactory } from '@nestjs/core';
import { AppModule } from './app';
import { migrate } from './db';
import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
(async () => {
  await migrate();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  app.useStaticAssets(join(__dirname, '../public'));
  app.use((req: any, res: any, next: any) => { if (!/^\/(news|img\/)/.test(req.path)) res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
  app.getHttpAdapter().get('/', (_req: any, res: any) => res.redirect('/news'));
  for (const path of ['/login', '/register', '/verify-email', '/forgot-password', '/reset-password'])
    app.getHttpAdapter().get(path, (_req: any, res: any) => res.sendFile(join(__dirname, '../../cms-web/index.html')));
  await app.listen(process.env.PORT ?? 3000);
})();
