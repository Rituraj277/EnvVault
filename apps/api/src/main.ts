import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { VaultConfig } from './common/config';
import { HttpErrors } from './common/http-errors';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: ['error', 'warn', 'log'], abortOnError: false });
  const config = app.get(VaultConfig);
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.use(helmet({ strictTransportSecurity: config.secureCookies ? undefined : false }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (req.headers.origin !== config.origin || req.headers['x-envvault-request'] !== '1') {
        res.status(403).json({ statusCode: 403, message: 'Request origin verification failed.' });
        return;
      }
    }
    next();
  });
  app.use(express.json({ limit: '128kb' }));
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true, validationError: { target: false, value: false } }));
  app.useGlobalFilters(new HttpErrors());
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  await app.listen(config.port, config.host);
  console.log(`EnvVault API listening on ${config.host}:${config.port}`);
}
bootstrap().catch(() => { console.error('EnvVault API could not start. Check configuration and database connectivity.'); process.exit(1); });
