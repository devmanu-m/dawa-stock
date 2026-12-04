import 'dotenv/config';
import { Request, Response, NextFunction } from 'express';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { join } from 'path';
import * as express from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));

  app.enableCors();

  const clientDist = join(process.cwd(), 'client', 'dist');

  // Serve the React frontend and its static assets.
  app.use(express.static(clientDist));

  // Send React routes to index.html, but leave API routes to NestJS.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const apiRoutes = [
      '/auth',
      '/medicines',
      '/batches',
      '/stock',
      '/health',
    ];

    const isApiRoute = apiRoutes.some(
      (route) => req.path === route || req.path.startsWith(`${route}/`),
    );

    if (req.method === 'GET' && !isApiRoute && req.accepts('html')) {
      res.sendFile(join(clientDist, 'index.html'));
      return;
    }

    next();
  });

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}

void bootstrap();