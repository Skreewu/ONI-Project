import { TransactionType } from '../../module/transaction/transaction.types.js';

export type ChangeBalanceParams = {
  userId?: string;
  amount: string;
  transactionType: TransactionType;
};
