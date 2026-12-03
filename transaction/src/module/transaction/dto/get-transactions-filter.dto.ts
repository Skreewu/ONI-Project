import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { TransactionStatus, TransactionType } from '../transaction.types.js';

const toArray = ({ value }: { value: unknown }) => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};

export class GetTransactionsFilterDto {
  @ApiProperty({
    description: 'Идентификаторы транзакций',
    type: [String],
    required: false,
  })
  @IsOptional()
  @Transform(toArray)
  @IsString({ each: true })
  @Expose()
  ids?: string[];

  @ApiProperty({
    description: 'Идентификаторы пользователей',
    type: [String],
    required: false,
  })
  @IsOptional()
  @Transform(toArray)
  @IsString({ each: true })
  @Expose()
  userIds?: string[];

  @ApiProperty({
    description: 'Сумма',
    type: [String],
    required: false,
  })
  @IsOptional()
  @Transform(toArray)
  @IsString({ each: true })
  @Expose()
  amounts?: string[];

  @ApiProperty({
    description: 'Тип транзакции',
    required: false,
    enum: TransactionType,
  })
  @Expose()
  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  @ApiProperty({
    description: 'Статус транзакции',
    required: false,
    enum: TransactionStatus,
  })
  @Expose()
  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  @ApiProperty({
    type: Number,
    required: false,
    example: 20,
  })
  @IsOptional()
  @IsNumber()
  readonly take?: number;

  @ApiProperty({
    type: Number,
    required: false,
    example: 20,
  })
  @IsOptional()
  @IsNumber()
  readonly skip?: number;
}
