import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserService } from './user.service.js';
import { UserRepository } from './user.repository.js';
import { REDIS_TOKEN } from '../../config/redis/redis.constant.js';
import { KafkaService } from '../../config/kafka/kafka.service.js';
import {
  BalanceChangedStatus,
  EventNameEnum,
  TransactionType,
} from './user.types.js';

describe('UserService', () => {
  let service: UserService;
  const redisMock = {
    del: vi.fn(),
  };
  const userRepositoryMock = {
    findById: vi.fn(),
    deleteUser: vi.fn(),
    changeBalance: vi.fn(),
  };
  const kafkaServiceMock = {
    produce: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: REDIS_TOKEN, useValue: redisMock },
        { provide: UserRepository, useValue: userRepositoryMock },
        { provide: KafkaService, useValue: kafkaServiceMock },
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

  it('should deposit funds and produce COMPLETED event', async () => {
    userRepositoryMock.findById.mockResolvedValue({
      userId: 'user-1',
      balance: '100',
      isDeleted: false,
    });
    userRepositoryMock.changeBalance.mockResolvedValue(undefined);
    kafkaServiceMock.produce.mockResolvedValue(undefined);

    await service.changeBalance({
      userId: 'user-1',
      amount: '50',
      transactionId: 'tx-1',
      transactionType: TransactionType.DEPOSIT,
    });

    expect(userRepositoryMock.changeBalance).toHaveBeenCalledWith({
      userId: 'user-1',
      balance: '150',
    });
    expect(kafkaServiceMock.produce).toHaveBeenCalledWith({
      eventName: EventNameEnum.BalanceChanged,
      data: {
        transactionId: 'tx-1',
        status: BalanceChangedStatus.COMPLETED,
        recipient: undefined,
        amount: '50',
      },
    });
  });

  it('should produce FAILED event on insufficient funds during Kafka event', async () => {
    userRepositoryMock.findById.mockResolvedValue({
      userId: 'user-1',
      balance: '30',
      isDeleted: false,
    });
    kafkaServiceMock.produce.mockResolvedValue(undefined);

    await service.changeBalance({
      userId: 'user-1',
      amount: '50',
      transactionId: 'tx-2',
      transactionType: TransactionType.WITHDRAWL,
    });

    expect(userRepositoryMock.changeBalance).not.toHaveBeenCalled();
    expect(kafkaServiceMock.produce).toHaveBeenCalledWith({
      eventName: EventNameEnum.BalanceChanged,
      data: {
        transactionId: 'tx-2',
        status: BalanceChangedStatus.FAILED,
      },
    });
  });

  it('should throw ConflictException on insufficient funds via HTTP when transactionId is absent', async () => {
    userRepositoryMock.findById.mockResolvedValue({
      userId: 'user-1',
      balance: '30',
      isDeleted: false,
    });

    await expect(
      service.changeBalance({
        userId: 'user-1',
        amount: '50',
        transactionType: TransactionType.WITHDRAWL,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should throw NotFoundException when user does not exist via HTTP', async () => {
    userRepositoryMock.findById.mockResolvedValue(null);

    await expect(
      service.changeBalance({
        userId: 'missing',
        amount: '50',
        transactionType: TransactionType.DEPOSIT,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should return UserDto without password fields in findOne', async () => {
    userRepositoryMock.findById.mockResolvedValue({
      userId: 'user-1',
      login: 'student',
      phone: '79001112233',
      firstName: 'Ivan',
      lastName: 'Ivanov',
      passwordHash: 'secret-hash',
      passwordSalt: 'secret-salt',
      balance: '100',
      isDeleted: false,
    });

    const result = await service.findOne('user-1');

    expect(result).toEqual({
      userId: 'user-1',
      login: 'student',
      phone: '79001112233',
      firstName: 'Ivan',
      lastName: 'Ivanov',
      balance: '100',
    });
  });

  it('should throw NotFoundException in findOne when user is deleted', async () => {
    userRepositoryMock.findById.mockResolvedValue({
      userId: 'user-1',
      isDeleted: true,
    });

    await expect(service.findOne('user-1')).rejects.toThrow(NotFoundException);
  });
});
