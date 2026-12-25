import { INestApplication, Logger, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: false,
  });
  const config = app.get(ConfigService);

  const apiPrefix = config.get<string>('app.apiPrefix') ?? 'api';
  const port = config.get<number>('app.port') ?? 3000;
  const isProd = config.get<string>('app.env') === 'production';

  // JSON tanasi chegarasi. Express standarti — 100 KB, oflayn
  // navbat (`POST /activity/sessions/batch`) esa undan kattaroq:
  // 300 heartbeat, har birida sahifa o'tishlari bilan ~170 KB.
  // Chegaradan oshgan so'rov xom `413` oladi, ya'ni ilova
  // `results[]` ni ko'rmaydi va navbatning qaysi qismi
  // hisoblanganini bila olmaydi. 1 MB — realistik navbatdan
  // ancha keng, lekin cheksiz emas.
  app.useBodyParser('json', { limit: '1mb' });

  // Reverse-proxy ortidagi haqiqiy mijoz IP'si (rate limiting uchun muhim).
  app.set('trust proxy', 1);

  // Xavfsizlik sarlavhalari — faqat productionda. Dev/test'da o'chiq, chunki
  // Swagger UI va integratsiya sinovlariga xalaqit berishi mumkin.
  // CSP o'chirilgan — JSON API'da foydasi kam va Swagger UI'ni buzadi.
  if (isProd) {
    app.use(helmet({ contentSecurityPolicy: false }));
  }

  app.setGlobalPrefix(apiPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // CORS: productionda allowlist (CORS_ORIGINS sozlangan bo'lsa); dev/test'da
  // barcha origin ochiq (qulaylik uchun).
  const corsOrigins = config.get<string[]>('app.corsOrigins') ?? [];
  app.enableCors(
    isProd && corsOrigins.length
      ? { origin: corsOrigins, credentials: true, maxAge: 86400 }
      : { origin: true, maxAge: 86400 },
  );

  setupSwagger(app, apiPrefix);

  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`🚀 Falaq backend ishga tushdi: http://localhost:${port}/${apiPrefix}`);
  logger.log(`📚 Swagger hujjatlar: http://localhost:${port}/${apiPrefix}/docs`);
}

/** Swagger (OpenAPI) hujjatlarini `/{prefix}/docs` manzilida ochadi. */
function setupSwagger(app: INestApplication, prefix: string): void {
  const config = new DocumentBuilder()
    .setTitle('Falaq API')
    .setContact('Developer', 'https://t.me/dinMuhammad05', 'qosimovmirjalol829@gmail.com')
    .setDescription('Falaq nashriyoti — audio va elektron kitoblar platformasi API')
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'access-token')
    .addGlobalParameters({
      name: 'x-lang',
      in: 'header',
      required: false,
      description: "Javob tili (bo'sh bo'lsa — uz)",
      schema: {
        type: 'string',
        enum: ['uz', 'uz-Cyrl', 'ru', 'en'],
        default: 'uz',
      },
    })
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(`${prefix}/docs`, app, document, {
    swaggerOptions: { persistAuthorization: true },
  });
}

bootstrap();
