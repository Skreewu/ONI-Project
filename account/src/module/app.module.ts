import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { UserModule } from './user/user.module.js';
import { DatabaseModule } from './database/database.module.js';

@Module({
  imports: [
    UserModule,
    ConfigModule.forRoot(),
    DatabaseModule,
  ],
})
export class AppModule {}
