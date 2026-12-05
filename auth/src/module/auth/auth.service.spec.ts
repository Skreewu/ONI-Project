import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { InternalAccountService } from '../../internal/account/account.service.js';
import { REDIS_TOKEN } from '../../config/redis/redis.constant.js';

describe('AuthService', () => {
  let service: AuthService;
  const redisMock = {
    get: vi.fn(),
    set: vi.fn(),
  };
  const accountServiceMock = {
    verification: vi.fn(),
    GetUsersByFilter: vi.fn(),
  };
  const jwtServiceMock = {
    sign: vi.fn().mockReturnValue('signed-token'),
    verify: vi.fn(),
  };
  const configServiceMock = {
    get: vi.fn().mockReturnValue('test-value'),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    jwtServiceMock.sign.mockReturnValue('signed-token');
    configServiceMock.get.mockReturnValue('test-value');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: REDIS_TOKEN, useValue: redisMock },
        { provide: InternalAccountService, useValue: accountServiceMock },
        { provide: JwtService, useValue: jwtServiceMock },
        { provide: ConfigService, useValue: configServiceMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should cache userId in Redis on login when cache misses', async () => {
    accountServiceMock.verification.mockResolvedValue(true);
    redisMock.get.mockResolvedValue(null);
    accountServiceMock.GetUsersByFilter.mockResolvedValue({
      items: [{ userId: 'user-1', login: 'student' }],
      total: 1,
    });

    const tokens = await service.login({ login: 'student', password: 'secret' });

    expect(accountServiceMock.GetUsersByFilter).toHaveBeenCalledWith({
      logins: ['student'],
    });
    expect(redisMock.set).toHaveBeenCalledWith('student', 'user-1');
    expect(tokens).toEqual({ access: 'signed-token', refresh: 'signed-token' });
  });

  it('should use cached userId from Redis without calling Account filter', async () => {
    accountServiceMock.verification.mockResolvedValue(true);
    redisMock.get.mockResolvedValue('user-1');

    const tokens = await service.login({ login: 'student', password: 'secret' });

    expect(accountServiceMock.GetUsersByFilter).not.toHaveBeenCalled();
    expect(redisMock.set).not.toHaveBeenCalled();
    expect(tokens).toEqual({ access: 'signed-token', refresh: 'signed-token' });
  });
});
