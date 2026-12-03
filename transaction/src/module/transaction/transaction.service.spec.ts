import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { TransactionService } from './transaction.service.js';
import { TransactionRepository } from './transaction.repository.js';
import { KafkaService } from '../../config/kafka/kafka.service.js';
import {
  BalanceChangedStatus,
  EventNameEnum,
  TransactionStatus,
  TransactionType,
} from './transaction.types.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { TransactionEntity } from './entities/transaction.entity.js';

describe('TransactionService', () => {
  let transactionService: TransactionService;
  const transactionRepositoryMock = {
    createTransaction: vi.fn(),
    updateStatus: vi.fn(),
    findById: vi.fn(),
    findByParams: vi.fn(),
  };
  const kafkaServiceMock = {
    produce: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        {
          provide: TransactionRepository,
          useValue: transactionRepositoryMock,
        },
        {
          provide: KafkaService,
          useValue: kafkaServiceMock,
        },
      ],
    }).compile();

    transactionService = module.get(TransactionService);
  });

  describe('create', () => {
    it('should create deposit transaction and emit TransactionSaved event', async () => {
      const dto: CreateTransactionDto = {
        amount: '100',
        userId: 'user-1',
        transactionType: TransactionType.DEPOSIT,
      };

      const createdTransaction: TransactionEntity = {
        id: 'tx-1',
        amount: '100',
        userId: 'user-1',
        type: TransactionType.DEPOSIT,
        status: TransactionStatus.INPROGRESS,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      transactionRepositoryMock.createTransaction.mockResolvedValue(
        createdTransaction,
      );
      kafkaServiceMock.produce.mockResolvedValue(undefined);

      const result = await transactionService.create(dto);

      expect(transactionRepositoryMock.createTransaction).toHaveBeenCalledWith({
        userId: dto.userId,
        amount: dto.amount,
        type: dto.transactionType,
      });
      expect(kafkaServiceMock.produce).toHaveBeenCalledWith({
        eventName: EventNameEnum.TransactionSaved,
        data: {
          userId: dto.userId,
          amount: dto.amount,
          transactionId: createdTransaction.id,
          transactionType: dto.transactionType,
        },
      });
      expect(result.id).toBe('tx-1');
    });

    it('should create withdrawal transaction with recipient for TRANSFER', async () => {
      const dto: CreateTransactionDto = {
        amount: '50',
        userId: 'user-1',
        transactionType: TransactionType.TRANSFER,
        recipient: 'user-2',
      };

      const withdrawalTx: TransactionEntity = {
        id: 'tx-w',
        amount: '-50',
        userId: 'user-1',
        type: TransactionType.TRANSFER,
        status: TransactionStatus.INPROGRESS,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      transactionRepositoryMock.createTransaction.mockResolvedValue(
        withdrawalTx,
      );
      kafkaServiceMock.produce.mockResolvedValue(undefined);

      await transactionService.create(dto);

      expect(transactionRepositoryMock.createTransaction).toHaveBeenCalledWith({
        userId: 'user-1',
        amount: '-50',
        type: TransactionType.TRANSFER,
      });
      expect(kafkaServiceMock.produce).toHaveBeenCalledWith({
        eventName: EventNameEnum.TransactionSaved,
        data: {
          userId: 'user-1',
          amount: '50',
          transactionId: 'tx-w',
          transactionType: TransactionType.WITHDRAWL,
          recipient: 'user-2',
        },
      });
    });

    it('should throw BadRequestException for TRANSFER without recipient', async () => {
      await expect(
        transactionService.create({
          amount: '50',
          userId: 'user-1',
          transactionType: TransactionType.TRANSFER,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('updateStatus', () => {
    it('should update status to COMPLETED and trigger deposit for recipient', async () => {
      const depositTx: TransactionEntity = {
        id: 'tx-d',
        amount: '50',
        userId: 'user-2',
        type: TransactionType.TRANSFER,
        status: TransactionStatus.INPROGRESS,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      transactionRepositoryMock.updateStatus.mockResolvedValue(undefined);
      transactionRepositoryMock.createTransaction.mockResolvedValue(depositTx);
      kafkaServiceMock.produce.mockResolvedValue(undefined);

      await transactionService.updateStatus({
        transactionId: 'tx-w',
        status: BalanceChangedStatus.COMPLETED,
        recipient: 'user-2',
        amount: '50',
      });

      expect(transactionRepositoryMock.updateStatus).toHaveBeenCalledWith(
        'tx-w',
        TransactionStatus.COMPLETED,
      );
      expect(transactionRepositoryMock.createTransaction).toHaveBeenCalledWith({
        userId: 'user-2',
        amount: '50',
        type: TransactionType.TRANSFER,
      });
      expect(kafkaServiceMock.produce).toHaveBeenCalledWith({
        eventName: EventNameEnum.TransactionSaved,
        data: {
          userId: 'user-2',
          amount: '50',
          transactionId: 'tx-d',
          transactionType: TransactionType.DEPOSIT,
        },
      });
    });

    it('should update status to FAILED and not trigger deposit', async () => {
      transactionRepositoryMock.updateStatus.mockResolvedValue(undefined);

      await transactionService.updateStatus({
        transactionId: 'tx-w',
        status: BalanceChangedStatus.FAILED,
      });

      expect(transactionRepositoryMock.updateStatus).toHaveBeenCalledWith(
        'tx-w',
        TransactionStatus.FAILED,
      );
      expect(
        transactionRepositoryMock.createTransaction,
      ).not.toHaveBeenCalled();
      expect(kafkaServiceMock.produce).not.toHaveBeenCalled();
    });
  });
});
