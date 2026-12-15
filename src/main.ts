import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { json } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const production = process.env.NODE_ENV === 'production';
  const appOrigin = process.env.APP_ORIGIN;
  const sessionTtl = Number(process.env.SESSION_TTL_HOURS ?? 8);

  if (production && (!appOrigin || !appOrigin.startsWith('https://'))) {
    throw new Error('APP_ORIGIN con HTTPS es obligatorio en producción.');
  }
  if (!Number.isInteger(sessionTtl) || sessionTtl < 1 || sessionTtl > 168) {
    throw new Error('SESSION_TTL_HOURS debe ser un entero entre 1 y 168.');
  }

  app.setGlobalPrefix('api');
  app.use(json({ limit: '25mb', strict: true }));
  app.use(helmet({
    contentSecurityPolicy: production ? {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
      },
    } : false,
    crossOriginEmbedderPolicy: false,
  }));
  if (production) {
    app.use('/api/docs', (_request: Request, response: Response, next: NextFunction) => {
      response.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'",
      );
      next();
    });
  }
  app.getHttpAdapter().getInstance().set('trust proxy', production ? 1 : false);
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
  }));

  const openApiConfig = new DocumentBuilder()
    .setTitle('Precio Claro API')
    .setDescription('API de inventario, compras, catálogo, usuarios y auditoría de Precio Claro.')
    .setVersion('1.0.0')
    .addCookieAuth('precio_claro_session')
    .addBearerAuth()
    .build();
  const openApiDocument = SwaggerModule.createDocument(app, openApiConfig);
  SwaggerModule.setup('docs', app, openApiDocument, {
    useGlobalPrefix: true,
    jsonDocumentUrl: 'docs-json',
    yamlDocumentUrl: 'docs-yaml',
  });

  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? (production ? '0.0.0.0' : '127.0.0.1');
  await app.listen(port, host);
  console.log(`Precio Claro Nest API escuchando en el puerto ${port}`);
}

void bootstrap();