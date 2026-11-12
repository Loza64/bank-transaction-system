import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { IsMoneyAmount, Trim } from '../../../shared/dto/common.validators';
import { DateRangeQueryDto } from '../../account/application/account.dto';
import { TRANSACTION_TYPES, type TransactionType } from '../domain/transaction';

const ACCOUNT_NUMBER = /^\d{12}$/;
const ACCOUNT_NUMBER_MESSAGE = '$property debe ser un número de cuenta de 12 dígitos';

export class CashOperationDto {
  @Trim()
  @IsString()
  @Matches(ACCOUNT_NUMBER, { message: ACCOUNT_NUMBER_MESSAGE })
  accountNumber!: string;

  @IsString()
  @IsMoneyAmount()
  amount!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(255)
  description?: string;
}

export class DepositDto extends CashOperationDto {}

export class WithdrawalDto extends CashOperationDto {}

export class TransferDto {
  @Trim()
  @IsString()
  @Matches(ACCOUNT_NUMBER, { message: ACCOUNT_NUMBER_MESSAGE })
  sourceAccountNumber!: string;

  @Trim()
  @IsString()
  @Matches(ACCOUNT_NUMBER, { message: ACCOUNT_NUMBER_MESSAGE })
  destinationAccountNumber!: string;

  @IsString()
  @IsMoneyAmount()
  amount!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(255)
  description?: string;
}

export class ReversalDto {
  @Trim()
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  reason!: string;
}

export class TransactionQueryDto extends DateRangeQueryDto {
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: TransactionType;

  @IsOptional()
  @Trim()
  @Matches(ACCOUNT_NUMBER, { message: ACCOUNT_NUMBER_MESSAGE })
  accountNumber?: string;
}
