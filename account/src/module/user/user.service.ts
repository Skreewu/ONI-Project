import * as crypto from 'node:crypto';
import * as argon from 'argon2';
import {
  Inject,
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserRepository } from './user.repository.js';
import { UserDto } from './dto/user.dto.js';
import GetUserFilterDto from './dto/get-users-filter.dto.js';
import { SignInDto } from './dto/sign-in.dto.js';
import { Redis } from 'ioredis';
import { REDIS_TOKEN } from '../../config/redis/redis.constant.js';
import { KafkaService } from '../../config/kafka/kafka.service.js';
import {
  BalanceChangedStatus,
  EventBalanceChangedData,
  EventNameEnum,
  EventTransactionSavedData,
  TransactionType,
} from './user.types.js';
import { ChangeBalanceDto } from './dto/change-balance.dto.js';

@Injectable()
export class UserService {
  constructor(
    @Inject(REDIS_TOKEN)
    private readonly redis: Redis,
    private readonly userRepository: UserRepository,
    private readonly kafkaService: KafkaService,
  ) {}

  async verification({ login, password }: SignInDto): Promise<boolean> {
    const user = await this.userRepository.findByLogin(login);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    return argon.verify(user.passwordHash, password);
  }

  async create(user: CreateUserDto): Promise<UserDto> {
    const userExist = await this.userRepository.checkExistUser({
      phone: user.phone,
      login: user.login,
    });

    if (userExist) {
      throw new ConflictException('User already exist');
    }

    const salt = crypto.randomBytes(32);

    const hash = await argon.hash(user.password, {
      salt,
    });

    const createdUser = await this.userRepository.createUser({
      passwordHash: hash,
      passwordSalt: salt.toString('hex'),
      ...user,
    });

    return new UserDto(createdUser);
  }

  async changeBalance(
    params: EventTransactionSavedData | ChangeBalanceDto,
  ): Promise<void> {
    const { userId, amount, transactionType, transactionId, recipient } = params;

    try {
      const user = await this.userRepository.findById(userId);
      if (!user || user.isDeleted) {
        throw new NotFoundException('User not found');
      }

      const currentBalance = Number(user.balance || 0);
      const numericAmount = Math.abs(Number(amount));
      if (Number.isNaN(currentBalance) || Number.isNaN(numericAmount)) {
        throw new ConflictException('Invalid balance amount');
      }

      let newBalance = currentBalance;

      if (transactionType === TransactionType.DEPOSIT) {
        newBalance = currentBalance + numericAmount;
      } else if (transactionType === TransactionType.WITHDRAWL) {
        newBalance = currentBalance - numericAmount;
      }

      if (newBalance < 0) {
        throw new ConflictException('Insufficient funds');
      }

      await this.userRepository.changeBalance({
        userId,
        balance: newBalance.toString(),
      });

      if (transactionId) {
        const data: EventBalanceChangedData = {
          transactionId,
          status: BalanceChangedStatus.COMPLETED,
          recipient,
          amount,
        };

        await this.kafkaService.produce({
          eventName: EventNameEnum.BalanceChanged,
          data,
        });
      }
    } catch (error: unknown) {
      if (transactionId) {
        const data: EventBalanceChangedData = {
          transactionId,
          status: BalanceChangedStatus.FAILED,
        };

        await this.kafkaService.produce({
          eventName: EventNameEnum.BalanceChanged,
          data,
        });
        return;
      }
      throw error;
    }
  }

  async findAll(getUserFilterDto: GetUserFilterDto): Promise<{
    items: UserDto[];
    total: number;
  }> {
    const { items: users, total } =
      await this.userRepository.findAndCount(getUserFilterDto);
    const dtos = users.map((user) => new UserDto(user));
    return { items: dtos, total };
  }

  async findOne(id: string): Promise<UserDto> {
    const user = await this.userRepository.findById(id);
    if (!user || user.isDeleted) {
      throw new NotFoundException('User not found');
    }

    return new UserDto(user);
  }

  update(id: string, updateUserDto: UpdateUserDto) {
    const { userId: _userId, password: _password, ...fields } = updateUserDto;
    const cleanFields = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    );
    return this.userRepository.updateUser({ ...cleanFields, userId: id });
  }

  async remove(id: string) {
    const user = await this.userRepository.findById(id);

    if (user) {
      await this.redis.del(user.login);
    }

    return this.userRepository.deleteUser(id);
  }
}
