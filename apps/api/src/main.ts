import { NestFactory } from '@nestjs/core';
import { AppModule } from './app';
import { migrate } from './db';
import { join } from 'node:path';
(async () => {
  await migrate();
  const app = await NestFactory.create(AppModule);
  app.use((req: any, res: any, next: any) => { if (!req.path.startsWith('/news')) res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
  app.getHttpAdapter().get('/', (_req: any, res: any) => res.sendFile(join(__dirname, '../../cms-web/index.html')));
  await app.listen(process.env.PORT ?? 3000);
})();
