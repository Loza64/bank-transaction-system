import { randomInt } from 'node:crypto';

export const ACCOUNT_TYPES = ['CHECKING', 'SAVINGS', 'INTERNAL'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const CUSTOMER_ACCOUNT_TYPES = ['CHECKING', 'SAVINGS'] as const;
export type CustomerAccountType = (typeof CUSTOMER_ACCOUNT_TYPES)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'FROZEN', 'CLOSED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export interface AccountRecord {
  id: number;
  number: string;
  userId: number | null;
  type: AccountType;
  currency: string;
  balance: string;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
}

export interface AccountListParams {
  page: number;
  pageSize: number;
  userId?: number;
  type?: AccountType;
  status?: AccountStatus;
}

export const toAccountResponse = (account: AccountRecord) => ({
  id: account.id,
  number: account.number,
  ownerId: account.userId,
  type: account.type,
  currency: account.currency,
  balance: account.balance,
  status: account.status,
  createdAt: account.createdAt,
  updatedAt: account.updatedAt,
  closedAt: account.closedAt,
});

export const generateAccountNumber = (randomBelow: (max: number) => number = randomInt): string => {
  const firstDigit = String(1 + randomBelow(9));
  const body = firstDigit + Array.from({ length: 10 }, () => String(randomBelow(10))).join('');
  return body + luhnCheckDigit(body);
};

export const luhnCheckDigit = (digits: string): number => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
  }
  return (10 - (sum % 10)) % 10;
};

export const isValidAccountNumber = (value: string): boolean =>
  /^\d{12}$/.test(value) && luhnCheckDigit(value.slice(0, 11)) === Number(value[11]);
