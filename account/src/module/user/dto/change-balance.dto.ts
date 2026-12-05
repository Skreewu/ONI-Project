import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { TransactionType } from '../user.types.js';

export class ChangeBalanceDto {
  @ApiProperty({
    description: 'Идентификатор пользователя',
    required: true,
    type: String,
  })
  @Expose()
  @IsString()
  userId: string;

  @ApiProperty({
    description: 'Сумма',
    required: true,
    type: String,
  })
  @Expose()
  @IsString()
  amount: string;

  @ApiProperty({
    description: 'Тип транзакции',
    required: true,
    enum: TransactionType,
  })
  @Expose()
  @IsEnum(TransactionType)
  transactionType: TransactionType;

  @ApiProperty({
    description: 'Идентификатор транзакции',
    required: false,
    type: String,
  })
  @Expose()
  @IsOptional()
  @IsString()
  transactionId?: string;

  @ApiProperty({
    description: 'Идентификатор получателя',
    required: false,
    type: String,
  })
  @Expose()
  @IsOptional()
  @IsString()
  recipient?: string;
}
