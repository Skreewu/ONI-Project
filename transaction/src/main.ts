import { NestFactory } from '@nestjs/core';
import { AppModule } from './module/app.module.js';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger, ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions } from '@nestjs/microservices';
import { kafkaOptionsFactory } from './config/kafka/kafka.config.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  const logger = new Logger('HTTP');
  app.use((req: any, res: any, next: any) => {
    res.on('finish', () => {
      logger.log(`${req.method} ${req.originalUrl} ${res.statusCode}`);
    });
    next();
  });

  app.setGlobalPrefix(config.get('HTTP_PREFIX') ?? '/api/transaction');

  app.connectMicroservice<MicroserviceOptions>(kafkaOptionsFactory());

  const configSwagger = new DocumentBuilder()
    .setTitle(`${config.get('SERVICE_NAME')} microservice`)
    .setDescription('API Documentation')
    .addServer(
      `http://${config.get('HTTP_HOST')}:${config.get('HTTP_PORT')}${config.get('HTTP_PREFIX')}`,
    )
    .build();

  const document = SwaggerModule.createDocument(app, configSwagger, {
    ignoreGlobalPrefix: true,
  });

  SwaggerModule.setup(`${config.get('HTTP_PREFIX')}/docs`, app, document);

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  await app.startAllMicroservices();
  await app.listen(config.get('HTTP_PORT') ?? 9002);
}

await bootstrap();
