import { type Request, type Response } from 'express';
import { getAuthUser } from '../../../../shared/auth/auth-user';
import { AppError } from '../../../../shared/errors/AppError';
import { toTransactionResponse } from '../../domain/transaction';
import { type PostingResult, type TransactionService } from '../../application/transaction.service';
import {
  type DepositDto,
  type ReversalDto,
  type TransactionQueryDto,
  type TransferDto,
  type WithdrawalDto,
} from '../../application/transaction.dto';
import { PaginationParser } from '../../../../shared/pagination/pagination.parser';
import { mapPagination } from '../../../../shared/pagination/pagination.types';

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_.:-]{8,100}$/;

const readIdempotencyKey = (req: Request): string | undefined => {
  const key = req.get('Idempotency-Key');
  if (key === undefined) {
    return undefined;
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new AppError('Idempotency-Key debe tener 8-100 caracteres alfanuméricos (se recomienda un UUID)', 400);
  }
  return key;
};

const sendPosting = (res: Response, { transaction, replayed }: PostingResult): void => {
  res.location(`/api/transactions/${transaction.id}`);
  if (replayed) {
    res.setHeader('Idempotent-Replayed', 'true');
  }
  res.status(replayed ? 200 : 201).json({ data: toTransactionResponse(transaction) });
};

export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  deposit = async (req: Request, res: Response): Promise<void> => {
    sendPosting(res, await this.transactionService.deposit(getAuthUser(req), req.body as DepositDto, readIdempotencyKey(req)));
  };

  withdraw = async (req: Request, res: Response): Promise<void> => {
    sendPosting(res, await this.transactionService.withdraw(getAuthUser(req), req.body as WithdrawalDto, readIdempotencyKey(req)));
  };

  transfer = async (req: Request, res: Response): Promise<void> => {
    sendPosting(res, await this.transactionService.transfer(getAuthUser(req), req.body as TransferDto, readIdempotencyKey(req)));
  };

  reverse = async (req: Request, res: Response): Promise<void> => {
    sendPosting(
      res,
      await this.transactionService.reverse(
        getAuthUser(req),
        Number(req.params.id),
        req.body as ReversalDto,
        readIdempotencyKey(req),
      ),
    );
  };

  list = async (req: Request, res: Response): Promise<void> => {
    const page = await this.transactionService.list(getAuthUser(req), req.validatedQuery as TransactionQueryDto);
    res.status(200).json(new PaginationParser(mapPagination(page, toTransactionResponse)));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const transaction = await this.transactionService.getById(getAuthUser(req), Number(req.params.id));
    res.status(200).json({ data: toTransactionResponse(transaction) });
  };
}
