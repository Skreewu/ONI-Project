import { Module } from '@nestjs/common';

import { redisOptionsModuleFactory } from './redis.config.js';
import { createRedisConnection } from './redis.service.js';
import { REDIS_MODULE_OPTIONS, REDIS_TOKEN } from './redis.constant.js';
import type { RedisModuleOptions } from './redis.interface.js';

@Module({
  providers: [
    {
      provide: REDIS_MODULE_OPTIONS,
      useFactory: (): RedisModuleOptions => redisOptionsModuleFactory(),
    },
    {
      inject: [REDIS_MODULE_OPTIONS],
      provide: REDIS_TOKEN,
      useFactory: (options: RedisModuleOptions) =>
        createRedisConnection(options),
    },
  ],
  exports: [REDIS_TOKEN],
})
export class RedisModule {}
