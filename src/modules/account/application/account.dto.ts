import { Type } from 'class-transformer';
import { IsDate, IsIn, IsInt, IsOptional, IsPositive, IsString, Matches } from 'class-validator';
import { UpperTrim } from '../../../shared/dto/common.validators';
import { PaginationQueryDto } from '../../../shared/pagination/pagination-query.dto';
import {
  ACCOUNT_STATUSES,
  ACCOUNT_TYPES,
  type AccountStatus,
  type AccountType,
  CUSTOMER_ACCOUNT_TYPES,
  type CustomerAccountType,
} from '../domain/account';

export class OpenAccountDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  userId?: number;

  @IsIn(CUSTOMER_ACCOUNT_TYPES)
  type!: CustomerAccountType;

  @UpperTrim()
  @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'currency debe ser un código ISO 4217 de 3 letras (ej. USD)' })
  currency!: string;
}

export class UpdateAccountStatusDto {
  @IsIn(ACCOUNT_STATUSES)
  status!: AccountStatus;
}

export class AccountQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  userId?: number;

  @IsOptional()
  @IsIn(ACCOUNT_TYPES)
  type?: AccountType;

  @IsOptional()
  @IsIn(ACCOUNT_STATUSES)
  status?: AccountStatus;
}

export class DateRangeQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}
