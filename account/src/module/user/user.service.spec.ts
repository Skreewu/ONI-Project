import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { UserService } from './user.service.js';
import { UserRepository } from './user.repository.js';
import { REDIS_TOKEN } from '../../config/redis/redis.constant.js';

describe('UserService', () => {
  let service: UserService;
  const redisMock = {
    del: vi.fn(),
  };
  const userRepositoryMock = {
    findById: vi.fn(),
    deleteUser: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: REDIS_TOKEN, useValue: redisMock },
        { provide: UserRepository, useValue: userRepositoryMock },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should delete user login from Redis before deleting from DB', async () => {
    userRepositoryMock.findById.mockResolvedValue({
      userId: 'user-1',
      login: 'student',
    });
    redisMock.del.mockResolvedValue(1);
    userRepositoryMock.deleteUser.mockResolvedValue(undefined);

    await service.remove('user-1');

    expect(redisMock.del).toHaveBeenCalledWith('student');
    expect(userRepositoryMock.deleteUser).toHaveBeenCalledWith('user-1');
  });

  it('should skip Redis deletion when user does not exist', async () => {
    userRepositoryMock.findById.mockResolvedValue(null);
    userRepositoryMock.deleteUser.mockResolvedValue(undefined);

    await service.remove('missing-id');

    expect(redisMock.del).not.toHaveBeenCalled();
    expect(userRepositoryMock.deleteUser).toHaveBeenCalledWith('missing-id');
  });
});
