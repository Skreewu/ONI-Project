import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module.js';
import { InternalAccountModule } from '../internal/account/account.module.js';
import { TransactionModule } from './transaction/transaction.module.js';

@Module({
  imports: [
    ConfigModule.forRoot(),
    DatabaseModule,
    InternalAccountModule,
    TransactionModule,
  ],
})
export class AppModule {}
